/*
 * rt-demo: a periodic real-time task on QNX 8.0.
 *
 * This is the starter for the QNX Global Hackathon project. It uses
 * QNX-specific APIs on purpose, so the "evidence of QNX use" requirement
 * is easy to point at:
 *   - ChannelCreate / ConnectAttach / MsgReceivePulse  (QNX message passing)
 *   - SIGEV_PULSE_INIT + timer_create                   (timer delivers pulses)
 *   - ClockCycles + SYSPAGE_ENTRY(qtime)                (cycle-accurate timing)
 *   - ClockPeriod                                       (system tick resolution)
 *
 * It runs a periodic loop (default 1 kHz) at SCHED_FIFO priority and reports
 * how far each wake-up lands from the ideal period (jitter). Replace the
 * body of do_work() with your project's real-time job.
 */
#include <errno.h>
#include <inttypes.h>
#include <pthread.h>
#include <sched.h>
#include <signal.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>

#ifndef __QNXNTO__
#error "This project targets QNX 8.0. Build it with qcc from the QNX SDP (see README.md)."
#endif

#include <sys/neutrino.h>
#include <sys/syspage.h>

#define PULSE_CODE_TICK (_PULSE_CODE_MINAVAIL + 0)
#define HIST_BUCKETS 8

typedef struct {
    long period_us;
    long iterations;
    int priority;
} options_t;

/* Your project's per-cycle work goes here. Keep it bounded in time. */
static void do_work(long cycle)
{
    (void)cycle;
}

static void usage(const char *prog)
{
    fprintf(stderr,
            "usage: %s [-p period_us] [-n iterations] [-r priority]\n"
            "  -p  period in microseconds (default 1000 = 1 kHz)\n"
            "  -n  number of cycles to run (default 5000)\n"
            "  -r  SCHED_FIFO priority 1..255 (default 50)\n",
            prog);
}

static int parse_args(int argc, char **argv, options_t *o)
{
    int c;
    o->period_us = 1000;
    o->iterations = 5000;
    o->priority = 50;
    while ((c = getopt(argc, argv, "p:n:r:h")) != -1) {
        switch (c) {
        case 'p': o->period_us = strtol(optarg, NULL, 10); break;
        case 'n': o->iterations = strtol(optarg, NULL, 10); break;
        case 'r': o->priority = (int)strtol(optarg, NULL, 10); break;
        default: usage(argv[0]); return -1;
        }
    }
    if (o->period_us <= 0 || o->iterations <= 0 || o->priority < 1 || o->priority > 255) {
        usage(argv[0]);
        return -1;
    }
    return 0;
}

int main(int argc, char **argv)
{
    options_t opt;
    if (parse_args(argc, argv, &opt) != 0) {
        return EXIT_FAILURE;
    }

    /* Run this thread at a fixed real-time priority. */
    struct sched_param sp = { .sched_priority = opt.priority };
    int rc = pthread_setschedparam(pthread_self(), SCHED_FIFO, &sp);
    if (rc != EOK) {
        fprintf(stderr, "warning: SCHED_FIFO prio %d failed: %s (run as root?)\n",
                opt.priority, strerror(rc));
    }

    /* A private channel and a connection to it: the timer sends pulses here. */
    int chid = ChannelCreate(_NTO_CHF_PRIVATE);
    if (chid == -1) {
        perror("ChannelCreate");
        return EXIT_FAILURE;
    }
    int coid = ConnectAttach(0, 0, chid, _NTO_SIDE_CHANNEL, 0);
    if (coid == -1) {
        perror("ConnectAttach");
        return EXIT_FAILURE;
    }

    struct sigevent ev;
    SIGEV_PULSE_INIT(&ev, coid, opt.priority, PULSE_CODE_TICK, 0);

    timer_t tid;
    if (timer_create(CLOCK_MONOTONIC, &ev, &tid) == -1) {
        perror("timer_create");
        return EXIT_FAILURE;
    }

    struct _clockperiod cp;
    if (ClockPeriod(CLOCK_REALTIME, NULL, &cp, 0) == 0) {
        printf("system tick: %lu ns\n", (unsigned long)cp.nsec);
    }

    const uint64_t cps = SYSPAGE_ENTRY(qtime)->cycles_per_sec;
    const double period_ns = (double)opt.period_us * 1000.0;
    printf("period: %ld us, cycles: %ld, priority: %d, cycles/sec: %" PRIu64 "\n",
           opt.period_us, opt.iterations, opt.priority, cps);

    struct itimerspec its;
    its.it_value.tv_sec = opt.period_us / 1000000;
    its.it_value.tv_nsec = (opt.period_us % 1000000) * 1000;
    its.it_interval = its.it_value;
    if (timer_settime(tid, 0, &its, NULL) == -1) {
        perror("timer_settime");
        return EXIT_FAILURE;
    }

    /* Jitter buckets in microseconds: <1, <2, <5, <10, <20, <50, <100, >=100 */
    static const double edges_us[HIST_BUCKETS - 1] = { 1, 2, 5, 10, 20, 50, 100 };
    long hist[HIST_BUCKETS] = { 0 };
    double min_dev = 1e18, max_dev = -1e18, sum_abs = 0.0;
    uint64_t prev = 0;

    for (long i = 0; i <= opt.iterations; i++) {
        struct _pulse pulse;
        if (MsgReceivePulse(chid, &pulse, sizeof(pulse), NULL) == -1) {
            perror("MsgReceivePulse");
            return EXIT_FAILURE;
        }
        uint64_t now = ClockCycles();
        if (pulse.code != PULSE_CODE_TICK) {
            continue;
        }
        if (i > 0) { /* first pulse only sets the baseline */
            double dev_ns = (double)(now - prev) * 1e9 / (double)cps - period_ns;
            double abs_us = (dev_ns < 0 ? -dev_ns : dev_ns) / 1000.0;
            if (dev_ns < min_dev) min_dev = dev_ns;
            if (dev_ns > max_dev) max_dev = dev_ns;
            sum_abs += abs_us;
            int b = 0;
            while (b < HIST_BUCKETS - 1 && abs_us >= edges_us[b]) b++;
            hist[b]++;
            do_work(i);
        }
        prev = now;
    }

    timer_delete(tid);
    ConnectDetach(coid);
    ChannelDestroy(chid);

    printf("\njitter vs. ideal period (%ld samples)\n", opt.iterations);
    printf("  min %+.2f us   max %+.2f us   mean |dev| %.2f us\n",
           min_dev / 1000.0, max_dev / 1000.0, sum_abs / (double)opt.iterations);
    static const char *labels[HIST_BUCKETS] = {
        "  <1 us", "  <2 us", "  <5 us", " <10 us", " <20 us", " <50 us", "<100 us", ">=100us"
    };
    for (int b = 0; b < HIST_BUCKETS; b++) {
        printf("  %s : %ld\n", labels[b], hist[b]);
    }
    return EXIT_SUCCESS;
}
