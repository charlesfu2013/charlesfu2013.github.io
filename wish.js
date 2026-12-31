/*
 * A private note to 2027, kept in this browser only.
 */
(function () {
  "use strict";

  const STORAGE_KEY = "charlesfu-2027-wish-v1";
  const MAX_LENGTH = 120;

  function initWish() {
    const form = document.getElementById("wish-form");
    const input = document.getElementById("wish-input");
    const counter = document.getElementById("wish-count");
    const saved = document.getElementById("wish-saved");
    const savedText = document.getElementById("wish-text");
    const savedDate = document.getElementById("wish-date");
    const editButton = document.getElementById("wish-edit");
    const status = document.getElementById("wish-status");
    const wrap = document.getElementById("wish-wrap");

    if (!form || !input || !counter || !saved || !savedText || !savedDate || !editButton || !status || !wrap) {
      return null;
    }

    let currentWish = null;

    function characterCount(text) {
      return Array.from(text).length;
    }

    function updateCounter() {
      counter.textContent = characterCount(input.value) + " / " + MAX_LENGTH;
    }

    function setStatus(message, isError) {
      status.textContent = message || "";
      status.classList.toggle("is-error", Boolean(isError));
    }

    function clearError() {
      input.removeAttribute("aria-invalid");
      if (status.classList.contains("is-error")) {
        setStatus("", false);
      }
    }

    function readStoredWish() {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) {
          return null;
        }
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed.text !== "string" || !parsed.text.trim()) {
          return null;
        }
        const text = parsed.text.trim();
        if (characterCount(text) > MAX_LENGTH) {
          return null;
        }
        return {
          text: text,
          createdAt: typeof parsed.createdAt === "string" ? parsed.createdAt : new Date().toISOString(),
        };
      } catch (error) {
        return null;
      }
    }

    function storeWish(wish) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(wish));
        return true;
      } catch (error) {
        return false;
      }
    }

    function formatSealedDate(isoDate) {
      const date = new Date(isoDate);
      if (Number.isNaN(date.getTime())) {
        return "封存于此刻";
      }
      try {
        const formatted = new Intl.DateTimeFormat("zh-CN", {
          year: "numeric",
          month: "long",
          day: "numeric",
          timeZone: "Asia/Shanghai",
        }).format(date);
        return "封存于 " + formatted;
      } catch (error) {
        return "封存于 " + date.toLocaleDateString("zh-CN");
      }
    }

    function showSaved(wish, message, moveFocus) {
      savedText.textContent = wish.text;
      savedDate.dateTime = wish.createdAt;
      savedDate.textContent = formatSealedDate(wish.createdAt);
      form.hidden = true;
      saved.hidden = false;
      wrap.classList.add("is-sealed");
      setStatus(message || "", false);
      if (moveFocus) {
        editButton.focus({ preventScroll: true });
      }
    }

    function openEditor() {
      const text = currentWish ? currentWish.text : savedText.textContent;
      input.value = text;
      updateCounter();
      saved.hidden = true;
      form.hidden = false;
      wrap.classList.remove("is-sealed");
      clearError();
      setStatus("修改后再次封存即可。", false);
      input.focus({ preventScroll: true });
      input.setSelectionRange(input.value.length, input.value.length);
    }

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      clearError();

      let text = input.value.replace(/\r\n/g, "\n").trim();
      const length = characterCount(text);

      if (!text) {
        input.setAttribute("aria-invalid", "true");
        setStatus("先写下一句话，再把它封存起来。", true);
        input.focus({ preventScroll: true });
        return;
      }

      if (length > MAX_LENGTH) {
        text = Array.from(text).slice(0, MAX_LENGTH).join("");
        input.value = text;
        updateCounter();
      }

      const wish = {
        text: text,
        createdAt: new Date().toISOString(),
      };

      if (!storeWish(wish)) {
        setStatus("当前浏览器不允许本地存储，这句话还没能封存。", true);
        return;
      }

      currentWish = wish;
      showSaved(wish, "已为你收好。等 2027 到来，再回来看看。", true);
    });

    input.addEventListener("input", function () {
      const characters = Array.from(input.value);
      if (characters.length > MAX_LENGTH) {
        input.value = characters.slice(0, MAX_LENGTH).join("");
      }
      updateCounter();
      clearError();
    });

    editButton.addEventListener("click", openEditor);

    const stored = readStoredWish();
    if (stored) {
      currentWish = stored;
      showSaved(stored, "", false);
    } else {
      updateCounter();
    }

    return {
      storageKey: STORAGE_KEY,
      maxLength: MAX_LENGTH,
      openEditor: openEditor,
    };
  }

  if (typeof document !== "undefined") {
    initWish();
  }
})();
