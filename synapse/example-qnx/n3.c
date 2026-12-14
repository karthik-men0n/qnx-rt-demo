/* SYNAPSE · Server · synthetic periodic job, QNX 8.0 */
#define SYN_NODE_ID "n3"
#define SYN_CHANNEL "syn_fff47400_n3"
#define SYN_HAS_INBOX 1
#define SYN_PRIORITY 12
#define SYN_PERIOD_MS 80
#define SYN_WCET_MS 6
#define SYN_DEADLINE_MS 80
#include "runtime.h"

int main(int argc, char **argv){
    link_t outputs[]={
        {"syn_fff47400_n1", SYN_PULSE, -1},
        {"syn_fff47400_n4", SYN_PULSE, -1},
        {NULL,0,-1}
    };
    return run_node(argc,argv,outputs);
}
