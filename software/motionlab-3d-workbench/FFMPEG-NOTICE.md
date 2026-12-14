# FFmpeg Notice

This package includes FFmpeg for local video decoding/transcoding.

The Windows executable was downloaded from the Windows builds linked by the FFmpeg download page:

```text
https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip
```

Bundled path:

```text
ffmpeg/bin/ffmpeg.exe
```

License files from the build are included under:

```text
ffmpeg/licenses/
```

FFmpeg is a separate open-source project. See the bundled license and README files for codec/build/license details.

## macOS Universal

macOS bundles a separate command-line FFmpeg 7.1 executable in
`Contents/Resources/ffmpeg/bin/ffmpeg`. The two unmodified architecture
slices come from the Intel and Apple Silicon distributions of
[imageio-ffmpeg 0.6.0](https://pypi.org/project/imageio-ffmpeg/0.6.0/#files),
combined with lipo and signed locally. FFmpeg reports GPL v2 or later.
See `ffmpeg/mac-licenses` for the licenses. The configuration is available
via `ffmpeg -buildconf`. [FFmpeg 7.1 source](https://ffmpeg.org/releases/ffmpeg-7.1.tar.xz)
and [build provenance](https://github.com/imageio/imageio-ffmpeg/tree/v0.6.0/binaries).
