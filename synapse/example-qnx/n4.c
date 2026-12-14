/* SYNAPSE · Logger · synthetic periodic job, QNX 8.0 */
#define SYN_NODE_ID "n4"
#define SYN_CHANNEL "syn_fff47400_n4"
#define SYN_HAS_INBOX 1
#define SYN_PRIORITY 10
#define SYN_PERIOD_MS 160
#define SYN_WCET_MS 8
#define SYN_DEADLINE_MS 160
#include "runtime.h"

int main(int argc, char **argv){
    link_t outputs[]={

        {NULL,0,-1}
    };
    return run_node(argc,argv,outputs);
}
