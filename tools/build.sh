set -eu
"${CXX:-clang++}" --target=wasm32 -std=c++20 -Wall -Wextra -Wconversion -Werror -O3 -fno-exceptions -fno-rtti -nostdlib -Wl,--no-entry -Wl,--export=landscape -Wl,--export=plane -Wl,--export=potential -Wl,--export=mark -Wl,--export=clearance -Wl,--strip-all src/field.cpp -o field.wasm
