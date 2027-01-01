"""Capture a deterministic silent portrait clip from a trusted local build.

Run npm run dev on localhost:5173 first, or use --port 4173 for vite preview.
Requires Python Playwright >=1.48, system Chromium, FFmpeg (libx264) and ffprobe.
Use --fps 24 for the 34 s review cut, --start 9 --seconds 1 for a quick sample.
Trusted local builds only. The software WebGL switch relaxes browser safeguards.
All captures remain in private/. Review source rights before any publication.
"""
import argparse
from base64 import b64decode
import json
from pathlib import Path
import subprocess
import tempfile
from time import monotonic
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright


def record(page, args, dest):
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.route('**/*', lambda route: route.continue_()
               if urlsplit(route.request.url).hostname in ('localhost', '127.0.0.1')
               else route.abort())
    # Freeze Vite live updates during the frame sequence.
    page.route_web_socket('**/*', lambda socket: None)
    page.goto(f'http://localhost:{args.port}/')
    page.wait_for_function('typeof window.renderFrame === "function"')
    page.evaluate('document.fonts.ready')
    # Cache the static paper layer once. Composite it in FFmpeg so Chromium
    # does not re-encode and transfer a full page of random noise every frame.
    page.evaluate("""() => {
        window.renderFrame(0)
        document.querySelector('canvas').style.visibility = 'hidden'
        document.body.style.background = 'white'
    }""")
    paper = dest.with_name('paper.png')
    page.screenshot(path=paper)
    total = round(args.seconds * args.fps)
    # Align both images before RGB conversion. On some FFmpeg builds the
    # last 8 columns turn black during unaligned 1080-pixel conversion.
    command = [
        'ffmpeg', '-hide_banner', '-loglevel', 'error', '-nostdin', '-y',
        '-f', 'image2pipe', '-framerate', str(args.fps), '-c:v', 'mjpeg', '-i', '-',
        '-i', str(paper), '-filter_complex_threads', '1',
        '-filter_complex', '[0:v]pad=1088:1920:0:0,format=gbrp[map];'
                           '[1:v]pad=1088:1920:0:0,format=gbrp[paper];'
                           '[map][paper]blend=all_mode=multiply,crop=1080:1920:0:0',
        '-an', '-c:v', 'libx264', '-threads', '2', '-preset', 'veryfast', '-crf', '16',
        '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(dest),
    ]
    start = monotonic()
    with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
        with encoder.stdin as pipe:
            for frame in range(total):
                data = page.evaluate("""t => {
                    window.renderFrame(t)
                    return document.querySelector('canvas').toDataURL('image/jpeg', .98).split(',')[1]
                }""", args.start + frame / args.fps)
                if errors:
                    raise RuntimeError(errors)
                pipe.write(b64decode(data))
                if frame % args.fps == 0:
                    print(f'{frame}/{total} frames, {monotonic()-start:.1f}s elapsed', flush=True)
        if encoder.wait():
            raise RuntimeError('FFmpeg failed')
    info = json.loads(subprocess.check_output([
        'ffprobe', '-v', 'error', '-show_streams', '-of', 'json', str(dest),
    ]))
    stream, = info['streams']
    if (stream['codec_name'], stream['width'], stream['height'], int(stream['nb_frames'])) != (
        'h264', 1080, 1920, total
    ):
        raise ValueError('Unexpected output format or frame count')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=5173)
    parser.add_argument('--start', type=float, default=0)
    parser.add_argument('--seconds', type=float, default=34)
    parser.add_argument('--fps', type=int, default=30)
    parser.add_argument('--chromium', default='/usr/bin/chromium')
    args = parser.parse_args()
    if not (1 <= args.fps <= 60 and 1 <= args.seconds <= 34 and 0 <= args.start <= 34 - args.seconds):
        parser.error('Use 1 to 60 fps and a clip of at least 1 second inside the 34-second shot.')
    folder = Path(__file__).resolve().parents[1] / 'private'
    folder.mkdir(exist_ok=True)
    output = folder / ('portrait.mp4' if args.seconds == 34 else 'sample.mp4')
    with tempfile.TemporaryDirectory(dir=folder) as tmp, sync_playwright() as runtime:
        browser = runtime.chromium.launch(executable_path=args.chromium, args=[
            '--disable-gpu', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
        ])
        page = browser.new_page(viewport={'width': 1080, 'height': 1920},
                                device_scale_factor=1, reduced_motion='reduce')
        dest = Path(tmp) / 'output.mp4'
        record(page, args, dest)
        browser.close()
        dest.replace(output)
    print(f'Saved {output}')


if __name__ == '__main__':
    main()
