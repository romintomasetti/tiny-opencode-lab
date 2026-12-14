FROM ubuntu:latest

# Install basic tools.
RUN <<EOF
    set -ex

    apt update

    apt install --yes --no-install-recommends ca-certificates git gpg gnupg2

    apt clean
EOF

# Install bun.
RUN <<EOF
    set -ex

    apt update

    apt install --yes --no-install-recommends curl unzip

    BUN_INSTALL="/opt/bun" bash -c "$(curl -fsSL https://bun.com/install)"

    apt clean
EOF

ENV PATH="/opt/bun/bin:$PATH"

# Install llama.cpp (built with OpenBLAS).
RUN <<EOF
    set -ex

    apt update

    apt install --yes --no-install-recommends build-essential cmake pkg-config libopenblas-dev

    git clone --depth 1 https://github.com/ggml-org/llama.cpp

    cd llama.cpp

    cmake -S . -B build \
        -DCMAKE_INSTALL_PREFIX=/opt/llama.cpp/ \
        -DGGML_BLAS=ON \
        -DGGML_BLAS_VENDOR=OpenBLAS

    cmake --build build --config Release --target install -j$(nproc)
EOF

ENV LD_LIBRARY_PATH="/opt/llama.cpp/lib:${LD_LIBRARY_PATH}"
ENV PATH="/opt/llama.cpp/bin:$PATH"

RUN llama-cli --help
