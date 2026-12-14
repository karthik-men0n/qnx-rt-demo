VARIANT ?= gcc_ntox86_64
PROGRAMS = n1 n2 n3 n4
.PHONY: all clean
all: $(PROGRAMS)
$(PROGRAMS): %: %.c runtime.h
	qcc -V$(VARIANT) -std=gnu11 -O2 -Wall -Wextra -o $@ $<
clean:
	rm -f $(PROGRAMS)
