"""Generate one fictional game skin locally with Tripo v3. Python 3.10+."""
import getpass
import json
import os
from pathlib import Path
import time
from urllib import request, parse, error

BASE = 'https://openapi.tripo3d.ai/v3'
LIMIT = 16 * 1024 * 1024


class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise ValueError('API redirect refused')


def generate(key, style, call, download, wait=time.sleep):
    prompt = ('Single long fictional arcade game blaster skin, stylized prop, '
              'static low-poly mesh, decorative only, no hands, no stand, '
              'long axis X facing positive X, Y up. Art direction: ' + style)
    task = call(key, '/generation/text-to-model',
                {'model': 'v3.1-20260211', 'prompt': prompt,
                 'face_limit': 40000, 'compress': 'geometry'})
    task_id = parse.quote(task['task_id'], safe='')
    for _ in range(600):
        wait(2)
        info = call(key, '/tasks/' + task_id)
        print(info['status'], info.get('progress', 0), '%', flush=True)
        if info['status'] == 'success':
            url = info['output']['model_url']
            if parse.urlsplit(url).scheme != 'https':
                raise ValueError('Invalid model URL')
            glb = download(url)
            if len(glb) > LIMIT or glb[:4] != b'glTF':
                raise ValueError('Expected a GLB under 16 MiB')
            return glb
        if info['status'] in ('failed', 'cancelled', 'canceled', 'expired', 'banned', 'unknown'):
            raise ValueError('Generation failed')
    raise TimeoutError('Task timed out')


def api(key, path, payload=None):
    data = json.dumps(payload).encode() if payload is not None else None
    req = request.Request(BASE + path, data=data, headers={
        'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json'})
    with request.build_opener(NoRedirect).open(req, timeout=35) as response:
        obj = json.load(response)
    if obj.get('code') != 0:
        raise ValueError('Tripo API error ' + str(obj.get('code')))
    return obj['data']


def fetch(url):
    with request.urlopen(url, timeout=90) as response:
        return response.read(LIMIT + 1)


if __name__ == '__main__':
    output = Path('First-Light-' + str(int(time.time())) + '.glb')
    style = input('遊戲外觀與配色（例如海藍、黃銅星紋） > ').strip()
    if not style or len(style) > 300:
        raise SystemExit('請輸入 1 至 300 字。')
    if input('送出一次 Tripo 生成任務，可能扣點。輸入 YES 繼續 > ') != 'YES':
        raise SystemExit('已取消。')
    key = os.environ.get('TRIPO_API_KEY') or getpass.getpass('Tripo API key > ').strip()
    if not key:
        raise SystemExit('缺少金鑰。')
    try:
        model = generate(key, style, api, fetch)
        with output.open('xb') as stream:
            stream.write(model)
        print('已存為', output, '。請到遊戲武器選單匯入 GLB。')
    except (error.URLError, OSError, ValueError, KeyError, TypeError) as exc:
        raise SystemExit('生成或下載失敗，請查看 Tripo 任務紀錄。' + type(exc).__name__) from None
