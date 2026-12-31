"""End-to-end browser checks for the 2027 countdown.

Requires the site on http://127.0.0.1:8765/ (or SITE_URL), Chrome and Selenium.
Usage: python tests/browser_check.py [screenshot-output-directory]
"""

import json
import os
import sys
import time
import traceback
from pathlib import Path

from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.common.action_chains import ActionChains
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.support.ui import WebDriverWait


ROOT = Path(__file__).resolve().parents[1]
OUT = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT / "tests" / "shots"
OUT.mkdir(parents=True, exist_ok=True)
URL = os.environ.get("SITE_URL", "http://127.0.0.1:8765/")

REPORT = {"url": URL, "started": time.strftime("%Y-%m-%d %H:%M:%S"), "checks": [], "viewports": {}, "console": {}}
DRIVER = None


def check(condition, message):
    if not condition:
        raise AssertionError(message)


def note(name, **details):
    REPORT["checks"].append({"name": name, "status": "passed", **details})
    print("[PASS]", name, json.dumps(details, ensure_ascii=False) if details else "")


def make_driver():
    options = Options()
    options.add_argument("--headless=new")
    options.add_argument("--no-sandbox")
    options.add_argument("--hide-scrollbars")
    options.add_argument("--mute-audio")
    options.add_argument("--enable-unsafe-swiftshader")
    options.add_argument("--ignore-gpu-blocklist")
    options.add_argument("--force-device-scale-factor=1")
    options.add_argument("--window-size=1600,1200")
    options.set_capability("goog:loggingPrefs", {"browser": "ALL"})
    return webdriver.Chrome(options=options)


def set_viewport(driver, width, height, mobile=False, dsf=1):
    driver.execute_cdp_cmd(
        "Emulation.setDeviceMetricsOverride",
        {
            "width": width,
            "height": height,
            "deviceScaleFactor": dsf,
            "mobile": mobile,
            "screenWidth": width,
            "screenHeight": height,
        },
    )
    driver.execute_cdp_cmd("Emulation.setTouchEmulationEnabled", {"enabled": bool(mobile)})


def js(driver, script, *args):
    return driver.execute_script(script, *args)


def wait_until(predicate, timeout=5, interval=0.08, message="condition"):
    deadline = time.monotonic() + timeout
    last_error = None
    while time.monotonic() < deadline:
        try:
            value = predicate()
            if value:
                return value
        except Exception as error:  # noqa: BLE001 - polling helper
            last_error = error
        time.sleep(interval)
    raise AssertionError("Timed out waiting for " + message + (": " + repr(last_error) if last_error else ""))


def wait_ready(driver):
    WebDriverWait(driver, 12).until(
        lambda d: js(
            d,
            "return document.readyState === 'complete' && !!window.Countdown2027 && "
            "!!window.Sky2027 && !!document.getElementById('days');",
        )
    )
    time.sleep(0.25)


def reset_page(driver, reset_media=True):
    if reset_media:
        driver.execute_cdp_cmd("Emulation.setEmulatedMedia", {"features": []})
    driver.get(URL)
    try:
        js(driver, "window.localStorage.clear();")
    except Exception:
        pass
    driver.refresh()
    wait_ready(driver)


def clear_logs(driver):
    driver.get_log("browser")


def collect_logs(driver, label):
    entries = driver.get_log("browser")
    severe = [entry for entry in entries if entry.get("level") == "SEVERE"]
    warnings = [entry for entry in entries if entry.get("level") == "WARNING"]
    REPORT["console"][label] = {
        "severe": [entry.get("message") for entry in severe],
        "warnings": [entry.get("message") for entry in warnings],
    }
    check(not severe, f"{label}: browser console has severe errors: {severe}")
    return warnings


def scroll_to(driver, selector, offset=30):
    return js(
        driver,
        """
        document.documentElement.style.scrollBehavior = 'auto';
        const el = document.querySelector(arguments[0]);
        const top = el.getBoundingClientRect().top + window.scrollY - arguments[1];
        window.scrollTo(0, Math.max(0, top));
        return window.scrollY;
        """,
        selector,
        offset,
    )


def set_textarea(driver, text):
    js(
        driver,
        """
        const el = document.getElementById('wish-input');
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
        setter.call(el, arguments[0]);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        """,
        text,
    )


def freeze_now(driver, fixed_ms):
    js(
        driver,
        """
        const fixed = Number(arguments[0]);
        if (!window.__qaRealNow) {
          window.__qaRealNow = Date.now;
        }
        Date.now = function () { return fixed; };
        window.Countdown2027.ui.render();
        """,
        fixed_ms,
    )


def restore_now(driver):
    js(
        driver,
        """
        if (window.__qaRealNow) {
          Date.now = window.__qaRealNow;
          delete window.__qaRealNow;
        }
        window.Countdown2027.ui.render();
        """,
    )


def timer_state(driver):
    return js(
        driver,
        """
        const display = (selector) => {
          const el = document.querySelector(selector);
          return el ? getComputedStyle(el).display : null;
        };
        return {
          state: document.documentElement.dataset.state,
          values: ['days', 'hours', 'minutes', 'seconds'].map(id => document.getElementById(id).textContent.trim()),
          caption: document.querySelector('.countdown-caption').innerText.replace(/\\s+/g, ' ').trim(),
          progressValue: document.getElementById('progress-value').textContent.trim(),
          progressNow: document.getElementById('progress-track').getAttribute('aria-valuenow'),
          progressLabel: document.getElementById('progress-label').textContent.trim(),
          timerLabel: document.getElementById('timer-grid').getAttribute('aria-label'),
          beforeDisplay: display('.hero-title .state-before'),
          afterDisplay: display('.hero-title .state-after'),
          days: window.Countdown2027.getSnapshot(Date.now()),
        };
        """,
    )


def audit_markup(driver):
    return js(
        driver,
        """
        const ids = [...document.querySelectorAll('[id]')].map(el => el.id);
        const duplicateIds = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
        const unnamedButtons = [...document.querySelectorAll('button')].filter(button => {
          const name = button.getAttribute('aria-label') || button.innerText.trim() || button.getAttribute('title');
          return !name;
        }).map(button => button.id || button.className);
        const anchors = [...document.querySelectorAll('a[href^="#"]')];
        const missingAnchors = anchors
          .map(anchor => anchor.getAttribute('href'))
          .filter(href => href === '#' || !document.querySelector(href));
        const insecureTargetBlank = [...document.querySelectorAll('a[target="_blank"]')]
          .filter(anchor => !(anchor.getAttribute('rel') || '').includes('noopener'))
          .map(anchor => anchor.href);
        const externalResources = performance.getEntriesByType('resource')
          .map(entry => entry.name)
          .filter(name => name.startsWith('http') && !name.startsWith(location.origin));
        const unlabeledFields = [...document.querySelectorAll('input, textarea, select')]
          .filter(field => !(field.labels && field.labels.length) && !field.getAttribute('aria-label'))
          .map(field => field.id || field.name);
        return {
          duplicateIds,
          unnamedButtons,
          missingAnchors,
          insecureTargetBlank,
          externalResources,
          unlabeledFields,
          h1Count: document.querySelectorAll('h1').length,
          lang: document.documentElement.lang,
          fonts: document.fonts.status,
          title: document.title,
        };
        """,
    )


def viewport_metrics(driver):
    return js(
        driver,
        """
        const rect = (el) => {
          const r = el.getBoundingClientRect();
          return {
            left: Number(r.left.toFixed(1)), top: Number(r.top.toFixed(1)),
            right: Number(r.right.toFixed(1)), bottom: Number(r.bottom.toFixed(1)),
            width: Number(r.width.toFixed(1)), height: Number(r.height.toFixed(1))
          };
        };
        const one = (selector) => rect(document.querySelector(selector));
        const values = [...document.querySelectorAll('.time-value')].map(el => ({
          text: el.textContent, rect: rect(el), font: parseFloat(getComputedStyle(el).fontSize)
        }));
        return {
          vw: window.innerWidth, vh: window.innerHeight,
          scrollWidth: document.documentElement.scrollWidth,
          pageHeight: document.documentElement.scrollHeight,
          header: one('#site-header'), brand: one('.brand'), sound: one('#sound-toggle'),
          hero: one('.hero'), eyebrow: one('.hero-eyebrow'), heroTitle: one('.hero-title'),
          lead: one('.hero-lead'), countdown: one('.countdown'), grid: one('.countdown-grid'),
          actions: one('.hero-actions'), foot: one('.hero-foot'),
          footDisplay: getComputedStyle(document.querySelector('.hero-foot')).display,
          skyToggle: one('#sky-lab-toggle'),
          units: [...document.querySelectorAll('.time-unit')].map(rect),
          values,
          buttons: [...document.querySelectorAll('.hero-actions .btn')].map(el => ({ text: el.innerText.trim().split('\\n')[0], rect: rect(el) })),
          state: document.documentElement.dataset.state,
          skyLayers: window.Sky2027.getLayers()
        };
        """,
    )


def intersects(a, b):
    return not (a["right"] <= b["left"] or a["left"] >= b["right"] or a["bottom"] <= b["top"] or a["top"] >= b["bottom"])


def test_structure_and_desktop_hero(driver):
    set_viewport(driver, 1440, 900)
    reset_page(driver)
    clear_logs(driver)
    wait_until(
        lambda: js(driver, "return window.Sky2027.getState().form > 0.98;"),
        timeout=5,
        message="particle sculpture to finish forming",
    )
    js(driver, "window.scrollTo(0, 0); window.Sky2027.launchShowcase(false);")
    wait_until(
        lambda: js(driver, "return window.Sky2027.getState().particles > 35;"),
        timeout=5,
        message="firework burst for desktop screenshot",
    )
    time.sleep(0.18)
    driver.save_screenshot(str(OUT / "desktop-hero.png"))

    metrics = viewport_metrics(driver)
    check(metrics["vw"] == 1440 and metrics["vh"] == 900, "desktop viewport is not 1440x900")
    check(metrics["scrollWidth"] <= metrics["vw"] + 1, f"desktop horizontal overflow: {metrics['scrollWidth']} > {metrics['vw']}")
    check(metrics["hero"]["height"] <= metrics["vh"] + 1, f"desktop hero taller than viewport: {metrics['hero']['height']}")
    check(metrics["actions"]["bottom"] <= metrics["vh"] - 8, f"desktop CTAs below fold: {metrics['actions']['bottom']}")
    check(metrics["footDisplay"] != "none" and metrics["foot"]["bottom"] <= metrics["vh"] - 2, "desktop scroll cue is not inside first viewport")
    check(not intersects(metrics["countdown"], metrics["skyToggle"]), "desktop sky toggle overlaps countdown")
    check(metrics["skyLayers"] == {k: True for k in ["aurora", "snow", "meteors", "fireworks"]}, "default atmosphere layers are not all on")
    check(js(driver, "return window.Sky2027.getState().webgl === true;"), "WebGL scene is not active in the browser")
    check(js(driver, "return window.Sky2027.getMode();") == "2027", "default 3D sculpture mode is not 2027")
    check(len(metrics["values"]) == 4 and all(value["font"] >= 70 for value in metrics["values"]), "desktop countdown numerals are missing or too small")

    audit = audit_markup(driver)
    check(audit["lang"] == "zh-CN", "document language is not zh-CN")
    check(audit["h1Count"] == 1, "page should have exactly one h1")
    check(not audit["duplicateIds"], f"duplicate ids: {audit['duplicateIds']}")
    check(not audit["unnamedButtons"], f"buttons without accessible names: {audit['unnamedButtons']}")
    check(not audit["missingAnchors"], f"internal anchors missing targets: {audit['missingAnchors']}")
    check(not audit["insecureTargetBlank"], f"target=_blank links missing noopener: {audit['insecureTargetBlank']}")
    check(not audit["unlabeledFields"], f"form controls without labels: {audit['unlabeledFields']}")
    check(not audit["externalResources"], f"page requests external resources: {audit['externalResources']}")
    check(audit["fonts"] == "loaded", f"font loading status: {audit['fonts']}")
    check("2027" in audit["title"], "page title does not mention 2027")

    state = timer_state(driver)
    expected_state = "celebration" if state["days"]["celebration"] else "before"
    check(state["state"] == expected_state, f"document state {state['state']} does not match clock ({expected_state})")
    check(all(value.isdigit() and len(value) >= 2 for value in state["values"]), f"invalid timer values: {state['values']}")
    note(
        "desktop structure, layout, countdown and self-contained assets",
        heroHeight=metrics["hero"]["height"],
        actionsBottom=metrics["actions"]["bottom"],
        timer=state["values"],
    )
    collect_logs(driver, "desktop-hero")


def test_countdown_states_and_celebration(driver):
    reset_page(driver)
    clear_logs(driver)
    wait_until(
        lambda: js(driver, "return window.Sky2027.getState().form > 0.98;"),
        timeout=5,
        message="sculpture forming before countdown state tests",
    )
    target = js(driver, "return window.Countdown2027.TARGET_MS;")

    freeze_now(driver, target - 3_600_000)
    state = timer_state(driver)
    check(state["state"] == "before", "one hour before midnight should be the before state")
    check(state["values"] == ["00", "01", "00", "00"], f"one hour before midnight shows {state['values']}")
    check(state["beforeDisplay"] != "none" and state["afterDisplay"] == "none", "before copy is not visible an hour before midnight")
    check(state["progressValue"] == "99.9%", f"year progress just before midnight should read 99.9%, got {state['progressValue']}")
    check(state["progressLabel"] == "2026 已走过", f"unexpected progress label: {state['progressLabel']}")

    freeze_now(driver, target - 1000)
    state = timer_state(driver)
    check(state["values"] == ["00", "00", "00", "01"], f"final second shows {state['values']}")
    check(state["state"] == "before", "the final second should still be before state")

    freeze_now(driver, target)
    state = timer_state(driver)
    check(state["state"] == "celebration", "midnight did not switch to celebration state")
    check(state["values"] == ["00", "00", "00", "00"], f"midnight should read zero, got {state['values']}")
    check(state["beforeDisplay"] == "none" and state["afterDisplay"] != "none", "celebration headline copy did not replace the countdown copy")
    check("2027 已到来" in state["caption"], f"celebration caption missing: {state['caption']}")
    check(state["progressValue"] == "100.0%" and state["progressLabel"] == "2026 → 2027 · 已抵达", "progress did not complete at midnight")
    check("已经到来" in state["timerLabel"], f"timer accessible label not updated: {state['timerLabel']}")
    wait_until(
        lambda: js(driver, "return window.Sky2027.getState().particles > 35;"),
        timeout=4,
        message="midnight celebration fireworks",
    )
    time.sleep(0.2)
    driver.save_screenshot(str(OUT / "desktop-celebration.png"))
    note("countdown flips to celebration at midnight", values=state["values"])

    freeze_now(driver, target + 90_061_000)
    state = timer_state(driver)
    check(state["state"] == "celebration", "after arrival should remain celebration state")
    check(state["values"] == ["01", "01", "01", "01"], f"elapsed time after arrival shows {state['values']}")
    restore_now(driver)
    time.sleep(0.25)
    note("count-up after arrival", elapsed="1d 1h 1m 1s")
    collect_logs(driver, "countdown-states")


def open_lab_with_pointer(driver):
    toggle = driver.find_element(By.ID, "sky-lab-toggle")
    if js(driver, "return document.getElementById('sky-lab-panel').hidden;"):
        toggle.click()
        wait_until(lambda: js(driver, "return !document.getElementById('sky-lab-panel').hidden;"), 2, message="sky lab opening")


def test_sky_lab(driver):
    reset_page(driver)
    clear_logs(driver)
    check(js(driver, "return Object.values(window.Sky2027.getLayers()).every(Boolean);"), "atmosphere layers should default to on")
    check(js(driver, "return window.Sky2027.getMode();") == "2027", "default sculpture mode should be 2027")
    check(js(driver, "return window.Sky2027.getState().webgl === true;"), "WebGL scene is not active")
    open_lab_with_pointer(driver)
    time.sleep(0.35)
    panel_metrics = js(
        driver,
        """
        const r = document.getElementById('sky-lab-panel').getBoundingClientRect();
        return {
          hidden: document.getElementById('sky-lab-panel').hidden,
          expanded: document.getElementById('sky-lab-toggle').getAttribute('aria-expanded'),
          left: r.left, top: r.top, right: r.right, bottom: r.bottom,
          vw: innerWidth, vh: innerHeight,
          options: [...document.querySelectorAll('#sky-lab-panel [data-layer]')].map(button => ({
            layer: button.dataset.layer, pressed: button.getAttribute('aria-pressed'), text: button.innerText.trim()
          })),
          modes: [...document.querySelectorAll('#sky-lab-panel [data-mode]')].map(button => ({
            mode: button.dataset.mode, pressed: button.getAttribute('aria-pressed'), text: button.innerText.trim()
          }))
        };
        """,
    )
    check(not panel_metrics["hidden"] and panel_metrics["expanded"] == "true", "sky lab did not open")
    check(panel_metrics["left"] >= -1 and panel_metrics["top"] >= -1 and panel_metrics["right"] <= panel_metrics["vw"] + 1 and panel_metrics["bottom"] <= panel_metrics["vh"] + 1, "sky lab panel is outside viewport")
    check(len(panel_metrics["options"]) == 4 and all(option["pressed"] == "true" for option in panel_metrics["options"]), "sky lab should expose four enabled atmosphere layers")
    check(
        [option["layer"] for option in panel_metrics["options"]] == ["aurora", "snow", "meteors", "fireworks"],
        "unexpected sky lab layer order",
    )
    check(len(panel_metrics["modes"]) == 2, "sky lab should expose two sculpture modes")
    check([mode["mode"] for mode in panel_metrics["modes"]] == ["2027", "tree"], "unexpected sculpture mode order")
    check([mode["pressed"] for mode in panel_metrics["modes"]] == ["true", "false"], "default sculpture mode buttons are wrong")
    driver.save_screenshot(str(OUT / "desktop-sky-lab.png"))
    note("scene panel opens with two sculpture modes and four atmosphere layers")

    ActionChains(driver).send_keys(Keys.ESCAPE).perform()
    wait_until(lambda: js(driver, "return document.getElementById('sky-lab-panel').hidden;"), 2, message="sky lab closing with Escape")
    check(js(driver, "return document.activeElement.id;") == "sky-lab-toggle", "Escape did not return focus to sky lab toggle")

    toggle = driver.find_element(By.ID, "sky-lab-toggle")
    toggle.send_keys(Keys.ENTER)
    wait_until(lambda: js(driver, "return !document.getElementById('sky-lab-panel').hidden;"), 2, message="keyboard sky lab open")
    check(js(driver, "return document.activeElement.dataset.mode || '';") == "2027", "keyboard open did not focus the first sculpture mode")
    ActionChains(driver).send_keys(Keys.TAB).perform()
    check(js(driver, "return document.activeElement.dataset.mode || '';") == "tree", "Tab did not move focus to the star-tree mode")
    ActionChains(driver).send_keys(Keys.SPACE).perform()
    wait_until(lambda: js(driver, "return window.Sky2027.getMode() === 'tree';"), 2, message="star-tree mode selected by keyboard")
    wait_until(lambda: js(driver, "return window.Sky2027.getState().morph > 0.35;"), 3, message="GPU morph toward the star tree")
    check(js(driver, "return document.querySelector('#sky-lab-panel [data-mode=tree]').getAttribute('aria-pressed');") == "true", "tree mode button was not marked pressed")
    stored = js(driver, "return JSON.parse(localStorage.getItem('charlesfu-2027-sky-v2'));")
    check(stored["mode"] == "tree", "sculpture mode preference was not persisted")
    ActionChains(driver).send_keys(Keys.ESCAPE).perform()
    wait_until(lambda: js(driver, "return document.getElementById('sky-lab-panel').hidden;"), 2, message="sky lab closing after keyboard mode switch")
    check(js(driver, "return document.activeElement.id;") == "sky-lab-toggle", "Escape did not restore focus after the mode switch")
    note("scene panel supports keyboard mode switching with GPU morph and focus return")

    open_lab_with_pointer(driver)
    driver.find_element(By.CSS_SELECTOR, "#sky-lab-panel [data-mode='2027']").click()
    wait_until(lambda: js(driver, "return window.Sky2027.getMode() === '2027';"), 2, message="returning to 2027 mode")
    ActionChains(driver).send_keys(Keys.ESCAPE).perform()
    wait_until(lambda: js(driver, "return document.getElementById('sky-lab-panel').hidden;"), 2, message="sky lab close before layer tests")

    for layer in ["aurora", "snow", "meteors", "fireworks"]:
        open_lab_with_pointer(driver)
        driver.find_element(By.CSS_SELECTOR, f"#sky-lab-panel [data-layer='{layer}']").click()
        wait_until(lambda layer=layer: js(driver, "return window.Sky2027.getLayers()[arguments[0]] === false;", layer), 2, message=f"{layer} toggle off")

    layers = js(driver, "return window.Sky2027.getLayers();")
    check(layers == {k: False for k in layers}, f"not all atmosphere layers turned off: {layers}")
    check(js(driver, "return window.Sky2027.launchAt(720, 220);") is False, "sky clicks should not launch fireworks when the fireworks layer is off")
    stored = js(driver, "return JSON.parse(localStorage.getItem('charlesfu-2027-sky-v2'));")
    check(all(value is False for value in stored["layers"].values()), "all-off sky preferences were not saved")
    check(stored["mode"] == "2027", "mode preference should still be 2027")
    ActionChains(driver).send_keys(Keys.ESCAPE).perform()

    driver.refresh()
    wait_ready(driver)
    layers = js(driver, "return window.Sky2027.getLayers();")
    check(all(value is False for value in layers.values()), "all-off sky preferences did not survive reload")
    pressed = js(driver, "return [...document.querySelectorAll('#sky-lab-panel [data-layer]')].map(b => b.getAttribute('aria-pressed'));")
    check(all(value == "false" for value in pressed), "sky lab switches did not reflect persisted all-off state")

    clear_logs(driver)
    driver.find_element(By.ID, "launch-firework").click()
    wait_until(lambda: js(driver, "return window.Sky2027.getLayers().fireworks === true;"), 2, message="fireworks auto-enabled by launch button")
    wait_until(lambda: js(driver, "return window.Sky2027.getState().rockets > 0;"), 2, message="showcase rockets after launch button")
    check(js(driver, "return document.querySelector('#sky-lab-panel [data-layer=fireworks]').getAttribute('aria-pressed');") == "true", "fireworks switch did not update when enabled by launch button")
    js(driver, "['aurora', 'snow', 'meteors'].forEach(name => window.Sky2027.setLayer(name, true));")
    check(js(driver, "return Object.values(window.Sky2027.getLayers()).every(Boolean);"), "failed to restore atmosphere layers")
    note("sky lab preferences persist and launch button re-enables fireworks")

    js(driver, "window.Sky2027.setMode('tree');")
    wait_until(lambda: js(driver, "return window.Sky2027.getMode() === 'tree';"), 2, message="tree mode set through API")
    driver.refresh()
    wait_ready(driver)
    check(js(driver, "return window.Sky2027.getMode();") == "tree", "sculpture mode did not survive reload")
    check(js(driver, "return document.querySelector('#sky-lab-panel [data-mode=tree]').getAttribute('aria-pressed');") == "true", "tree mode button not restored after reload")
    check(js(driver, "return window.Sky2027.getState().mode;") == "tree", "scene state mode was not restored after reload")
    note("sculpture mode persists across reloads")
    collect_logs(driver, "sky-lab")


def test_sound_toggle(driver):
    reset_page(driver)
    clear_logs(driver)
    button = driver.find_element(By.ID, "sound-toggle")
    check(button.get_attribute("aria-pressed") == "false", "sound should be off by default")
    button.click()
    wait_until(lambda: js(driver, "return document.getElementById('sound-toggle').getAttribute('aria-pressed') === 'true';"), 3, message="sound to start playing")
    wait_until(
        lambda: js(driver, "const a = document.getElementById('fireworks-audio'); return !a.paused && a.currentTime > 0.1;"),
        timeout=3,
        message="audio playback to advance",
    )
    audio = js(
        driver,
        "const a = document.getElementById('fireworks-audio'); return { paused: a.paused, time: a.currentTime, volume: a.volume };",
    )
    check(audio["paused"] is False and audio["time"] > 0.1 and audio["volume"] > 0.3, f"audio element is not playing: {audio}")
    check(js(driver, "return document.getElementById('sound-label').textContent;") == "关闭声音", "sound button label did not change when on")
    check(js(driver, "return document.getElementById('sound-toggle').classList.contains('is-on');"), "sound toggle is-on class missing")
    button.click()
    wait_until(lambda: js(driver, "return document.getElementById('sound-toggle').getAttribute('aria-pressed') === 'false';"), 2, message="sound to stop")
    check(js(driver, "return document.getElementById('fireworks-audio').paused;") is True, "audio should be paused after switching sound off")
    check(js(driver, "return document.getElementById('sound-label').textContent;") == "开启声音", "sound button label did not change when off")
    note("optional fireworks soundtrack toggles with a click", audioTime=round(audio["time"], 2))
    collect_logs(driver, "sound")


def test_wish_capsule(driver):
    reset_page(driver)
    clear_logs(driver)
    scroll_to(driver, "#wish", 50)
    time.sleep(0.25)
    submit = driver.find_element(By.CSS_SELECTOR, "#wish-form button[type='submit']")
    submit.click()
    check(js(driver, "return document.getElementById('wish-input').getAttribute('aria-invalid');") == "true", "empty wish should mark the field invalid")
    check("先写下一句话" in js(driver, "return document.getElementById('wish-status').textContent;"), "empty wish should show a helpful error")
    check(js(driver, "return !document.getElementById('wish-form').hidden;"), "form should remain visible after an empty submit")

    set_textarea(driver, "新" * 130)
    over = js(
        driver,
        "return { length: document.getElementById('wish-input').value.length, counter: document.getElementById('wish-count').textContent };",
    )
    check(over["length"] == 120 and over["counter"] == "120 / 120", f"wish truncation failed: {over}")

    final_wish = "愿 2027 的我，更勇敢，也更自在。"
    set_textarea(driver, final_wish)
    check(js(driver, "return document.getElementById('wish-count').textContent;") == f"{len(final_wish)} / 120", "wish counter did not follow the input")
    submit.click()
    wait_until(lambda: js(driver, "return !document.getElementById('wish-saved').hidden;"), 2, message="saved wish card")
    saved = js(
        driver,
        """
        return {
          formHidden: document.getElementById('wish-form').hidden,
          date: document.getElementById('wish-date').textContent.trim(),
          dateTime: document.getElementById('wish-date').dateTime,
          status: document.getElementById('wish-status').textContent.trim(),
          savedText: document.getElementById('wish-text').textContent,
          sealed: document.getElementById('wish-wrap').classList.contains('is-sealed'),
          stored: JSON.parse(localStorage.getItem('charlesfu-2027-wish-v1')),
          focused: document.activeElement.id
        };
        """,
    )
    check(saved["savedText"] == final_wish and saved["stored"]["text"] == final_wish, "saved wish text mismatch")
    check(saved["formHidden"] and saved["sealed"], "wish card did not switch to its sealed state")
    check(saved["date"].startswith("封存于") and bool(saved["dateTime"]), f"saved wish date missing: {saved}")
    check("已为你收好" in saved["status"], f"saved wish status missing: {saved['status']}")
    check(saved["focused"] == "wish-edit", "focus should move to the edit button after sealing a wish")
    time.sleep(0.3)
    driver.save_screenshot(str(OUT / "desktop-wish-saved.png"))
    note("wish capsule validates, limits and seals a note", characters=len(final_wish))

    driver.refresh()
    wait_ready(driver)
    scroll_to(driver, "#wish", 50)
    time.sleep(0.2)
    check(js(driver, "return !document.getElementById('wish-saved').hidden;") is True, "saved wish did not survive reload")
    check(js(driver, "return document.getElementById('wish-text').textContent;") == final_wish, "saved wish changed after reload")

    driver.find_element(By.ID, "wish-edit").click()
    check(js(driver, "return !document.getElementById('wish-form').hidden;") is True, "edit button did not reopen the form")
    check(js(driver, "return document.getElementById('wish-input').value;") == final_wish, "edit form did not load the saved wish")

    emoji_wish = "2027，去看看更大的世界。🌍"
    set_textarea(driver, emoji_wish)
    check(
        js(driver, "return document.getElementById('wish-count').textContent;") == f"{len(emoji_wish)} / 120",
        "counter does not count emoji as one character",
    )
    driver.find_element(By.CSS_SELECTOR, "#wish-form button[type='submit']").click()
    wait_until(lambda: js(driver, "return !document.getElementById('wish-saved').hidden;"), 2, message="edited wish to save")
    check(js(driver, "return document.getElementById('wish-text').textContent;") == emoji_wish, "edited wish was not saved")

    payload = '<img src=x onerror="window.__wishXss=1">'
    driver.find_element(By.ID, "wish-edit").click()
    set_textarea(driver, payload)
    driver.find_element(By.CSS_SELECTOR, "#wish-form button[type='submit']").click()
    wait_until(lambda: js(driver, "return !document.getElementById('wish-saved').hidden;"), 2, message="payload wish to save")
    xss = js(
        driver,
        "return { text: document.getElementById('wish-text').textContent, images: document.querySelectorAll('#wish-text img').length, fired: !!window.__wishXss };",
    )
    check(xss["text"] == payload and xss["images"] == 0 and xss["fired"] is False, f"wish text was not safely rendered as plain text: {xss}")
    note("wish persists across reload, can be edited and is rendered as plain text")
    collect_logs(driver, "wish")


def assert_viewport(driver, metrics, label):
    vw = metrics["vw"]
    vh = metrics["vh"]
    check(metrics["scrollWidth"] <= vw + 1, f"{label}: horizontal overflow {metrics['scrollWidth']} > {vw}")
    for name in ["countdown", "grid", "actions", "eyebrow", "heroTitle", "lead"]:
        rect = metrics[name]
        check(rect["left"] >= -1 and rect["right"] <= vw + 1, f"{label}: {name} extends outside viewport horizontally: {rect}")
    check(metrics["countdown"]["left"] >= -1 and metrics["countdown"]["right"] <= vw + 1, f"{label}: countdown outside viewport")
    for unit in metrics["units"]:
        check(unit["left"] >= metrics["countdown"]["left"] and unit["right"] <= metrics["countdown"]["right"] + 1, f"{label}: time unit outside countdown")
    for index in range(len(metrics["units"]) - 1):
        check(metrics["units"][index]["right"] <= metrics["units"][index + 1]["left"] + 1, f"{label}: time units overlap")
    for value in metrics["values"]:
        check(value["font"] >= 40, f"{label}: timer numeral too small ({value['font']}px)")
        check(value["rect"]["left"] >= metrics["countdown"]["left"] and value["rect"]["right"] <= metrics["countdown"]["right"], f"{label}: numeral clipped by countdown")
    check(metrics["eyebrow"]["bottom"] <= metrics["heroTitle"]["top"] + 3, f"{label}: eyebrow overlaps title")
    check(metrics["heroTitle"]["bottom"] <= metrics["lead"]["top"] + 3, f"{label}: title overlaps lead")
    check(metrics["lead"]["bottom"] <= metrics["countdown"]["top"] + 3, f"{label}: lead overlaps countdown")
    check(metrics["countdown"]["bottom"] <= metrics["actions"]["top"] + 3, f"{label}: countdown overlaps actions")
    check(metrics["brand"]["left"] >= -1 and metrics["sound"]["right"] <= vw + 1, f"{label}: header controls outside viewport")
    check(metrics["brand"]["right"] <= metrics["sound"]["left"] + 1, f"{label}: brand overlaps sound toggle")
    for button in metrics["buttons"]:
        check(button["rect"]["height"] >= 44, f"{label}: CTA too short: {button}")
        check(button["rect"]["left"] >= -1 and button["rect"]["right"] <= vw + 1, f"{label}: CTA outside viewport: {button}")
    check(metrics["skyToggle"]["left"] >= -1 and metrics["skyToggle"]["right"] <= vw + 1, f"{label}: sky toggle outside viewport")
    check(metrics["skyToggle"]["height"] >= 44, f"{label}: sky toggle too short")
    if vw > 1360:
        check(not intersects(metrics["countdown"], metrics["skyToggle"]), f"{label}: sky toggle overlaps countdown")
    else:
        check(not intersects(metrics["actions"], metrics["skyToggle"]), f"{label}: sky toggle overlaps CTAs")
    if metrics["footDisplay"] != "none" and metrics["foot"]["top"] < metrics["actions"]["bottom"]:
        check(not intersects(metrics["foot"], metrics["actions"]), f"{label}: scroll cue overlaps CTAs")
    if vw >= 960:
        check(metrics["hero"]["height"] <= vh + 1, f"{label}: desktop hero is taller than viewport ({metrics['hero']['height']})")
        check(metrics["actions"]["bottom"] <= vh - 8, f"{label}: desktop CTAs are below the fold ({metrics['actions']['bottom']})")
        if metrics["footDisplay"] != "none":
            check(metrics["foot"]["bottom"] <= vh - 2, f"{label}: desktop scroll cue is below the fold ({metrics['foot']['bottom']})")


def test_viewports(driver):
    viewports = [
        (1920, 1080, False),
        (1440, 900, False),
        (1366, 768, False),
        (1280, 800, False),
        (960, 900, False),
        (1024, 768, False),
        (768, 1024, False),
        (390, 844, True),
        (375, 667, True),
        (320, 568, True),
    ]
    screenshot_labels = {"1366x768", "1280x800", "960x900", "1024x768", "768x1024", "390x844", "375x667", "320x568"}
    for width, height, mobile in viewports:
        label = f"{width}x{height}"
        set_viewport(driver, width, height, mobile=mobile, dsf=1)
        reset_page(driver)
        clear_logs(driver)
        wait_until(
            lambda: js(driver, "return window.Sky2027.getState().form > 0.98;"),
            timeout=5,
            message=f"{label} particle sculpture forming",
        )
        js(driver, "window.scrollTo(0, 0); window.Sky2027.launchShowcase(false);")
        wait_until(
            lambda: js(driver, "return window.Sky2027.getState().particles > 50;"),
            timeout=4,
            message=f"{label} firework burst for screenshot",
        )
        time.sleep(0.15)
        metrics = viewport_metrics(driver)
        REPORT["viewports"][label] = metrics
        try:
            assert_viewport(driver, metrics, label)
        except AssertionError:
            driver.save_screenshot(str(OUT / f"failure-{label}.png"))
            raise
        if label in screenshot_labels:
            driver.save_screenshot(str(OUT / f"{label}-hero.png"))
        print(
            "[VIEWPORT]",
            label,
            "hero",
            metrics["hero"]["height"],
            "actionsBottom",
            metrics["actions"]["bottom"],
            "foot",
            metrics["foot"]["bottom"],
            "distToFoot",
            round(metrics["foot"]["bottom"] - metrics["actions"]["bottom"], 1),
            "skyTop",
            metrics["skyToggle"]["top"],
        )

        if label == "390x844":
            open_lab_with_pointer(driver)
            time.sleep(0.35)
            panel = js(
                driver,
                """
                const r = document.getElementById('sky-lab-panel').getBoundingClientRect();
                return {
                  left: r.left, top: r.top, right: r.right, bottom: r.bottom,
                  vw: innerWidth, vh: innerHeight,
                  visibleOptions: [...document.querySelectorAll('#sky-lab-panel [data-layer], #sky-lab-panel [data-mode]')].filter(el => el.offsetParent !== null).length,
                  expanded: document.getElementById('sky-lab-toggle').getAttribute('aria-expanded')
                };
                """,
            )
            check(panel["expanded"] == "true", "mobile sky lab did not open")
            check(panel["left"] >= -1 and panel["top"] >= -1 and panel["right"] <= panel["vw"] + 1 and panel["bottom"] <= panel["vh"] + 1, f"mobile sky lab panel outside viewport: {panel}")
            check(panel["visibleOptions"] == 6, "mobile scene panel should show both sculpture modes and all four atmosphere layers")
            driver.save_screenshot(str(OUT / "mobile-sky-lab.png"))
            driver.find_element(By.ID, "sky-lab-close").click()
            wait_until(lambda: js(driver, "return document.getElementById('sky-lab-panel').hidden;"), 2, message="mobile sky lab close")
            check(js(driver, "return document.activeElement.id;") == "sky-lab-toggle", "mobile close button did not return focus")
        if label == "1366x768":
            open_lab_with_pointer(driver)
            time.sleep(0.35)
            panel = js(
                driver,
                """
                const rect = (el) => {
                  const r = el.getBoundingClientRect();
                  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
                };
                return {
                  panel: rect(document.getElementById('sky-lab-panel')),
                  countdown: rect(document.querySelector('.countdown')),
                  vw: innerWidth, vh: innerHeight,
                  expanded: document.getElementById('sky-lab-toggle').getAttribute('aria-expanded')
                };
                """,
            )
            check(panel["expanded"] == "true", "1366 sky lab did not open")
            check(panel["panel"]["left"] >= -1 and panel["panel"]["top"] >= -1 and panel["panel"]["right"] <= panel["vw"] + 1 and panel["panel"]["bottom"] <= panel["vh"] + 1, f"1366 sky lab panel outside viewport: {panel}")
            check(not intersects(panel["countdown"], panel["panel"]), "1366 sky lab panel overlaps countdown")
            driver.save_screenshot(str(OUT / "1366x768-sky-lab.png"))
            driver.find_element(By.ID, "sky-lab-close").click()
            wait_until(lambda: js(driver, "return document.getElementById('sky-lab-panel').hidden;"), 2, message="1366 sky lab close")
        collect_logs(driver, f"viewport-{label}")
    note("responsive layouts from 320px phones to 1920px desktop", viewports=list(REPORT["viewports"].keys()))


def test_reduced_motion(driver):
    set_viewport(driver, 1440, 900)
    driver.execute_cdp_cmd(
        "Emulation.setEmulatedMedia",
        {"features": [{"name": "prefers-reduced-motion", "value": "reduce"}]},
    )
    reset_page(driver, reset_media=False)
    clear_logs(driver)
    check(js(driver, "return window.matchMedia('(prefers-reduced-motion: reduce)').matches;") is True, "reduced-motion media emulation is not active")
    time.sleep(0.35)
    state = js(driver, "return window.Sky2027.getState();")
    check(state["motionReduced"] is True, "sky engine did not pick up the reduced-motion preference")
    time.sleep(2.6)
    state = js(driver, "return window.Sky2027.getState();")
    check(state["rockets"] == 0 and state["particles"] == 0, f"automatic fireworks should pause under reduced motion: {state}")
    check(js(driver, "return getComputedStyle(document.querySelector('.ticker__track')).animationName;") == "none", "ticker animation should be disabled under reduced motion")
    check(js(driver, "return getComputedStyle(document.querySelector('.hero-title')).opacity;") == "1", "hero reveal should be visible without animation under reduced motion")
    check(js(driver, "return getComputedStyle(document.querySelector('.time-value')).animationName;") == "none", "digit tick animation should be disabled under reduced motion")
    driver.save_screenshot(str(OUT / "desktop-reduced-motion.png"))
    driver.find_element(By.ID, "launch-firework").click()
    wait_until(lambda: js(driver, "return window.Sky2027.getState().rockets > 0;"), 2, message="user-requested firework under reduced motion")
    check(js(driver, "return window.Sky2027.getState().motionReduced;") is True, "motion preference changed after explicit launch")
    driver.execute_cdp_cmd("Emulation.setEmulatedMedia", {"features": []})
    note("reduced-motion preference pauses ambient animation while explicit fireworks still work")
    collect_logs(driver, "reduced-motion")


def main():
    global DRIVER
    os.environ.setdefault("PYTHONIOENCODING", "utf-8")
    print("Testing", URL, "-> screenshots in", OUT)
    DRIVER = make_driver()
    try:
        test_structure_and_desktop_hero(DRIVER)
        test_countdown_states_and_celebration(DRIVER)
        test_sky_lab(DRIVER)
        test_sound_toggle(DRIVER)
        test_wish_capsule(DRIVER)
        test_viewports(DRIVER)
        test_reduced_motion(DRIVER)
        REPORT["status"] = "passed"
        print("\nALL BROWSER CHECKS PASSED")
        return 0
    except Exception as error:  # noqa: BLE001 - report any failure
        REPORT["status"] = "failed"
        REPORT["failure"] = {"message": str(error), "traceback": traceback.format_exc()}
        try:
            DRIVER.save_screenshot(str(OUT / "failure.png"))
            REPORT["console"]["failure"] = DRIVER.get_log("browser")
        except Exception:
            pass
        print("\nBROWSER CHECK FAILED:", error)
        traceback.print_exc()
        return 1
    finally:
        (OUT / "qa-report.json").write_text(json.dumps(REPORT, ensure_ascii=False, indent=2), encoding="utf-8")
        if DRIVER:
            DRIVER.quit()


if __name__ == "__main__":
    sys.exit(main())
