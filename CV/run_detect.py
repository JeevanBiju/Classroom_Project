import sys
from CV.detector import select_random_person_from_video

if __name__ == '__main__':
    if len(sys.argv) < 2:
        print('Usage: python run_detect.py <video_source> [out_path] [duration_seconds]')
        print('video_source can be a file path, RTSP URL, or camera index (0)')
        sys.exit(1)
    source = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else None
    duration = int(sys.argv[3]) if len(sys.argv) > 3 else 5
    res = select_random_person_from_video(source, out_path=out, duration_seconds=duration, max_frames=300)
    print(res)
