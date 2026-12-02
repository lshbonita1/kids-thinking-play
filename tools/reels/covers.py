# 릴스 표지 만들기: 영상에서 내용이 다 보이는 순간을 한 장 뽑아 insta/covers/<id>.jpg (인스타 cover_url로 씀)
# 새 스타일은 첫 장면이 빈 바탕에서 시작해서, 표지를 따로 안 주면 피드 · 그리드에 빈 화면으로 보여요.
# 사용: python3 tools/reels/covers.py [게시물id ...]  (없으면 예약표의 릴스 전부). 시각은 AT, 없으면 1초
import json, os, subprocess, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
AT = {'27_tip_joint': 3.6, '41_sheet_count': 4.2, '42_play_yesno': 1.8, '43_sheet_pattern': 4.2}
q = json.load(open(os.path.join(ROOT, 'insta', 'queue.json'), encoding='utf-8'))
want = set(sys.argv[1:])
os.makedirs(os.path.join(ROOT, 'insta', 'covers'), exist_ok=True)
for p in q['posts']:
    if p.get('type', 'reel') != 'reel' or not p.get('video') or (want and p['id'] not in want):
        continue
    out = os.path.join(ROOT, 'insta', 'covers', f"{p['id']}.jpg")
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(AT.get(p['id'], 1.0)), '-i', os.path.join(ROOT, p['video'].split('?')[0]),
                    '-frames:v', '1', '-q:v', '3', out], check=True)
    print('cover', p['id'])
