# Build with the QNX SDP 8.0 toolchain (qcc). Source the SDP environment first:
#   Linux/macOS:  source ~/qnx800/qnxsdp-env.sh
#   Windows:      %USERPROFILE%\qnx800\qnxsdp-env.bat
#
#   make                 # x86_64 (QEMU target)
#   make ARCH=aarch64    # Raspberry Pi 5 / other ARM64 targets
#   make clean

ARCH ?= x86_64

ifeq ($(ARCH),aarch64)
  VARIANT := gcc_ntoaarch64le
else ifeq ($(ARCH),x86_64)
  VARIANT := gcc_ntox86_64
else
  $(error ARCH must be x86_64 or aarch64)
endif

CC      := qcc -V$(VARIANT)
CFLAGS  += -Wall -Wextra -O2 -std=gnu11
LDFLAGS +=

BUILD   := build/$(ARCH)
BIN     := $(BUILD)/rt-demo
SRCS    := $(wildcard src/*.c)

all: $(BIN)

$(BIN): $(SRCS)
	@mkdir -p $(BUILD)
	$(CC) $(CFLAGS) -o $@ $(SRCS) $(LDFLAGS)

clean:
	rm -rf build

.PHONY: all clean
