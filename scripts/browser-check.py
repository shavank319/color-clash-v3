# Optional Python Playwright integration test; run server on port 4031.
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=__import__('os').environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage'])
 pages=[]
 for w,host in [(1280,'localhost'),(390,'127.0.0.1')]:
  c=b.new_context(viewport={'width':w,'height':830},is_mobile=w<500,has_touch=w<500)
  t=c.new_page();t.set_default_timeout(12000)
  t.on('pageerror',lambda e: print('PAGE ERROR',e,flush=True))
  t.goto('http://'+host+':4031/online',wait_until='domcontentloaded')
  pages.append(t)
 a,g=pages
 a.get_by_label('Your name',exact=True).fill('QA Host')
 a.get_by_label('Room format').select_option('2')
 a.get_by_role('button',name='Create private cup').click()
 code=a.locator('.room-code').inner_text()
 g.locator('#join-friend input').first.fill('QA Phone')
 g.locator('.room-code-input').fill(code)
 g.get_by_role('button',name='Join room').click()
 for t in pages:t.locator('.room-player').nth(1).wait_for()
 a.get_by_role('button',name='Start match').click()
 for t in pages:
  t.wait_for_selector('.match-talk .comms-bar')
  w,sw=t.evaluate('[innerWidth,document.documentElement.scrollWidth]')
  assert sw<=w+1,(w,sw)
  t.locator('.match-talk .comms-bar button').first.click()
 a.get_by_label('Message players').fill('V60 browser test')
 a.locator('.comms form button').click()
 g.locator('.comms-log').get_by_text('V60 browser test').wait_for()
 print('PASS desktop and 390px mobile isolated contexts: cup join/start, chat, layout',flush=True)
 t=b.new_page(viewport={'width':390,'height':830})
 t.goto('http://localhost:4031/',wait_until='domcontentloaded')
 t.get_by_label('Player name').fill('QA Campaign')
 t.get_by_role('button',name='Enter Color Clash',exact=False).click()
 t.get_by_text('Campaign',exact=True).wait_for()
 t.get_by_role('button',name='1. Classic',exact=False).click()
 print('PASS campaign entry',flush=True)
 b.close()
