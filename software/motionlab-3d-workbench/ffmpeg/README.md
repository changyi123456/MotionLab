# FFmpeg runtime

The MotionLab source repository does not commit `ffmpeg.exe` because the
third-party binary is 101 MB and exceeds GitHub's single-file limit.

For local development on Windows, either:

1. install FFmpeg and add it to `PATH`; or
2. download a Windows build from <https://ffmpeg.org/download.html> and place
   the executable at `ffmpeg/bin/ffmpeg.exe`.

The packaged MotionLab executable available from GitHub Releases already
contains the required FFmpeg runtime. License information for the bundled
build is retained in `ffmpeg/licenses/` and `FFMPEG-NOTICE.md`.

For macOS, provide a universal arm64 / x86_64 FFmpeg executable at
`ffmpeg/bin/ffmpeg` and include its licenses in `ffmpeg/mac-licenses/`.
Run `npm ci` and `npm run dist:mac` on a Mac. Use `lipo -archs ffmpeg/bin/ffmpeg`
to verify both slices before packaging. See FFMPEG-NOTICE.md for the build sources.
