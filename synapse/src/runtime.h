/* SYNAPSE benchmark for a trusted, isolated QNX 8.0 guest.
 * One SCHED_FIFO thread services timer jobs, synchronous requests and pulses.
 * Each release does synthetic CPU work and sends one token along each edge.
 * A received token is acknowledged/counted, never recursively forwarded.
 */
#ifndef __QNXNTO__
#error Compile this project with the QNX SDP 8.0 toolchain
#endif
#include <sys/neutrino.h>
#include <sys/dispatch.h>
#include <sys/iomsg.h>
#include <errno.h>
#include <stdint.h>
#include <inttypes.h>
#include <pthread.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sched.h>
#include <time.h>
#include <unistd.h>

enum { SYN_TICK = _PULSE_CODE_MINAVAIL, SYN_NOTICE, SYN_TOKEN = _IO_MAX + 1 };
enum { SYN_SEND, SYN_PULSE };
typedef struct { const char *peer; int mode; int coid; } link_t;
typedef struct { uint16_t type; uint32_t seq; } token_t;
typedef union { uint16_t type; token_t token; struct _pulse pulse; } inbox_t;
#define SYN_MS UINT64_C(1000000)
static void die(const char *s){ perror(s); exit(EXIT_FAILURE); }
static uint64_t now_ns(clockid_t clock){
    struct timespec ts;
    if(clock_gettime(clock,&ts)<0) die("clock_gettime");
    return (uint64_t)ts.tv_sec * 1000000000 + ts.tv_nsec;
}
static struct timespec stamp(uint64_t ns){
    struct timespec ts = { .tv_sec=(time_t)(ns/1000000000), .tv_nsec=(long)(ns%1000000000) };
    return ts;
}
static void connect_peers(link_t *links, uint64_t epoch){
    for(link_t *l=links; l->peer; ++l){
        while((l->coid=name_open(l->peer,0))==-1){
            if(now_ns(CLOCK_MONOTONIC)>=epoch) die(l->peer);
            const struct timespec retry = {0,10000000};
            nanosleep(&retry,NULL);
        }
    }
}
static void publish(link_t *links, uint32_t seq){
    for(link_t *l=links; l->peer; ++l){
        if(l->mode==SYN_PULSE){
            if(MsgSendPulse(l->coid,SYN_PRIORITY,SYN_NOTICE,(int)seq)<0) die("MsgSendPulse");
        }else{
            token_t m = {.type=SYN_TOKEN, .seq=seq};
            if(MsgSend(l->coid,&m,sizeof(m),NULL,0)<0) die("MsgSend");
        }
    }
}
static int run_node(int argc,char **argv,link_t *links){
    if(argc==2 && !strcmp(argv[1],"--epoch")){
        printf("%" PRIu64 "\n",now_ns(CLOCK_MONOTONIC)+3000*SYN_MS);
        return 0;
    }
    if(argc!=2){ fprintf(stderr,"Use sh run.sh\n"); return 1; }
    uint64_t epoch=strtoull(argv[1],NULL,10);
    name_attach_t *named=NULL;
    int chid;
    if(SYN_HAS_INBOX){
        named=name_attach(NULL,SYN_CHANNEL,0);
        if(!named) die("name_attach");
        chid=named->chid;
    }else{
        chid=ChannelCreate(_NTO_CHF_PRIVATE);
        if(chid<0) die("ChannelCreate");
    }
    int self=ConnectAttach(0,0,chid,_NTO_SIDE_CHANNEL,0);
    if(self<0) die("ConnectAttach");
    connect_peers(links,epoch);
    struct sched_param sp={.sched_priority=SYN_PRIORITY};
    int err=pthread_setschedparam(pthread_self(),SCHED_FIFO,&sp);
    if(err){errno=err;die("SCHED_FIFO");}
    struct sigevent event;
    SIGEV_PULSE_INIT(&event,self,SYN_PRIORITY,SYN_TICK,0);
    timer_t timer;
    if(timer_create(CLOCK_MONOTONIC,&event,&timer)<0) die("timer_create");
    struct itimerspec arm={.it_value=stamp(epoch),.it_interval=stamp(SYN_PERIOD_MS*SYN_MS)};
    if(now_ns(CLOCK_MONOTONIC)>=epoch){fprintf(stderr,"Startup too slow. Increase epoch lead time.\n");return 1;}
    if(timer_settime(timer,TIMER_ABSTIME,&arm,NULL)<0) die("timer_settime");
    uint32_t seq=0,sends=0,pulses=0;
    for(;;){
        inbox_t in={0};
        rcvid_t r=MsgReceive(chid,&in,sizeof(in),NULL);
        if(r==-1){if(errno==EINTR)continue;die("MsgReceive");}
        if(r>0){
            if(in.type==SYN_TOKEN){
                ++sends;
                if(MsgReply(r,EOK,NULL,0)<0) die("MsgReply");
            }else if(in.type==_IO_CONNECT){
                if(MsgReply(r,EOK,NULL,0)<0) die("connect reply");
            }else MsgError(r,ENOSYS);
            continue;
        }
        if(in.pulse.code==_PULSE_CODE_DISCONNECT){ConnectDetach(in.pulse.scoid);continue;}
        if(in.pulse.code==SYN_NOTICE){++pulses;continue;}
        if(in.pulse.code!=SYN_TICK)continue;
        uint64_t release=epoch+(uint64_t)seq*SYN_PERIOD_MS*SYN_MS;
        ++seq;
        uint64_t start=now_ns(CLOCK_MONOTONIC);
        /* Replace this synthetic workload with your own bounded task. */
        uint64_t until=now_ns(CLOCK_THREAD_CPUTIME_ID)+SYN_WCET_MS*SYN_MS;
        while(now_ns(CLOCK_THREAD_CPUTIME_ID)<until){}
        publish(links,seq);
        uint64_t finish=now_ns(CLOCK_MONOTONIC);
        uint64_t response=finish-release;
        printf("%s,%" PRIu32 ",%" PRIu64 ",%" PRIu64 ",%d,%" PRIu32 ",%" PRIu32 "\n",
            SYN_NODE_ID,seq,(start-release)/1000,response/1000,
            (int)(response>SYN_DEADLINE_MS*SYN_MS),sends,pulses);
        fflush(stdout);
    }
}
