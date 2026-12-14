/* SYNAPSE · Timer · synthetic periodic job, QNX 8.0 */
#define SYN_NODE_ID "n1"
#define SYN_CHANNEL "syn_fff47400_n1"
#define SYN_HAS_INBOX 1
#define SYN_PRIORITY 16
#define SYN_PERIOD_MS 20
#define SYN_WCET_MS 1
#define SYN_DEADLINE_MS 20
#include "runtime.h"

int main(int argc, char **argv){
    link_t outputs[]={
        {"syn_fff47400_n2", SYN_SEND, -1},
        {NULL,0,-1}
    };
    return run_node(argc,argv,outputs);
}
