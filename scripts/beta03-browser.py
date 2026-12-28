"""Local-only Chromium desktop/mobile emulation; no production requests."""
import os, re, subprocess
from playwright.sync_api import sync_playwright
env={**os.environ,'PORT':'0','ACCOUNT_DB':':memory:','ROOM_RECOVERY_KEY':'','SCORE_FILE':'','OPEN_GAME':'0'}
# Explicit origins are needed for browser transports; fixed port avoids guessing.
env.update(PORT='4039',CLIENT_ORIGIN='http://localhost:4039,http://127.0.0.1:4039',LOCAL_ONLY='1')
server=subprocess.Popen(['node','server/index.js'],env=env,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,text=True)
try:
 for line in server.stdout:
  if 'Server listening on port' in line:break
 else:raise RuntimeError('Server startup failed')
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
  contexts=[browser.new_context(viewport={'width':1280,'height':900}),browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)]
  a,b=[c.new_page() for c in contexts]
  errors=[]
  for t in (a,b):
   t.set_default_timeout(15000)
   t.on('pageerror',lambda e:errors.append(str(e)))
   t.goto('http://localhost:4039/online',wait_until='domcontentloaded')
  a.get_by_label('Your name',exact=True).fill('Desktop')
  b.get_by_label('Your name',exact=True).fill('Phone')
  a.get_by_role('button',name='Create room',exact=False).click()
  code=a.locator('.room-code').inner_text()
  b.goto('http://127.0.0.1:4039/online?mode=join&code='+code,wait_until='domcontentloaded')
  b.get_by_label('Your name',exact=True).fill('Phone')
  b.get_by_role('button',name='Join room',exact=False).click()
  for t in (a,b):t.locator('.room-player').nth(1).wait_for()
  a.get_by_role('button',name='Start match').click()
  for t in (a,b):
   t.locator('.game-grid').wait_for()
   assert t.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  print('PASS independent desktop/mobile browser contexts: invite URL, join, start, no horizontal overflow',flush=True)
  old=b.evaluate("sessionStorage.getItem('ccTicket')")
  assert old
  b.reload(wait_until='domcontentloaded')
  b.locator('.game-grid').wait_for()
  b.wait_for_function("(old)=>sessionStorage.getItem('ccTicket')!==old",arg=old)
  assert a.locator('.game-grid').is_visible()
  print('PASS match restored after mobile reload; host remains in match',flush=True)
  old=b.evaluate("sessionStorage.getItem('ccTicket')")
  contexts[1].set_offline(True)
  b.wait_for_timeout(1800)
  contexts[1].set_offline(False)
  b.locator('.game-grid').wait_for(timeout=20000)
  b.wait_for_function("(old)=>sessionStorage.getItem('ccTicket')!==old",arg=old,timeout=20000)
  print('PASS mobile simulated network interruption and seat recovery',flush=True)
  a.screenshot(path='reports/beta3/desktop.png')
  b.screenshot(path='reports/beta3/mobile.png')
  assert not errors, errors
  browser.close()
finally:
 server.terminate()
 server.wait(timeout=5)
