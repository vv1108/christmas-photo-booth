(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const paper = $("polaroid"),
    layer = $("stickerLayer"),
    photosEl = $("photos"),
    video = $("camera"),
    status = $("status"),
    count = $("countdown");
  const start = $("startCamera"),
    shoot = $("takePhotos"),
    save = $("savePhoto"),
    sizeInput = $("stickerSize"),
    sizeValue = $("sizeValue"),
    remove = $("deleteSticker");
  const types = [
    ["bow", "리본"],
    ["tree", "트리"],
    ["snowflake", "눈송이"],
    ["star", "별"],
    ["bear", "곰돌이"],
    ["gift", "선물"],
    ["candle", "촛불"],
    ["heart", "하트"],
    ["snowman", "눈사람"],
  ];
  const assets = Object.fromEntries(
    types.map(([id]) => [id, `stickers/${id}.png`])
  );
  const images = {};
  let stickers = [],
    selected = -1,
    pics = [],
    stream = null,
    busy = false,
    token = 0,
    frameColor = "#e9dcc4";
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  for (const [id, label] of types) {
    const b = document.createElement("button");
    b.type = "button";
    b.title = label;
    b.setAttribute("aria-label", label + " 스티커 추가");
    const im = new Image();
    im.src = assets[id];
    im.alt = label;
    b.append(im);
    $("stickerOptions").append(b);
    b.addEventListener("click", () => addSticker(id));
    const asset = new Image();
    asset.src = assets[id];
    images[id] = asset;
  }
  for (let i = 0; i < 25; i++) {
    let f = document.createElement("span");
    f.className = "snowflake";
    f.textContent = ["❄", "✳", "·"][i % 3];
    f.style.left = ((i * 37) % 100) + "%";
    f.style.fontSize = 10 + (i % 12) + "px";
    f.style.animationDuration = 7 + (i % 9) + "s";
    f.style.animationDelay = -i * 0.7 + "s";
    $("snowContainer").append(f);
  }
  function addSticker(id) {
    if (stickers.length >= 15) {
      status.textContent = "스티커는 최대 15개까지 추가할 수 있어요.";
      return;
    }
    let n = stickers.length;
    stickers.push({
      id,
      x: 25 + ((n * 19) % 55),
      y: 15 + ((n * 17) % 70),
      size: 45,
    });
    selected = stickers.length - 1;
    renderStickers();
  }
  function updateSelection() {
    let s = stickers[selected];
    sizeInput.disabled = !s;
    remove.disabled = !s;
    sizeValue.textContent = s ? s.size + "px" : "선택 없음";
    if (s) sizeInput.value = s.size;
    [...layer.children].forEach((el, i) =>
      el.classList.toggle("selected", i === selected)
    );
  }
  function renderStickers() {
    layer.replaceChildren();
    stickers.forEach((s, i) => {
      let b = document.createElement("button");
      b.type = "button";
      b.className = "placed-sticker";
      b.setAttribute("aria-label", "스티커 선택 및 이동");
      b.style.left = s.x + "%";
      b.style.top = s.y + "%";
      b.style.width = s.size + "px";
      b.style.height = s.size + "px";
      let im = new Image();
      im.src = assets[s.id];
      im.alt = "";
      b.append(im);
      b.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        selected = i;
        updateSelection();
        b.setPointerCapture(e.pointerId);
        const move = (ev) => {
          if (!b.hasPointerCapture(ev.pointerId)) return;
          const r = paper.getBoundingClientRect();
          const dx = ev.clientX - r.left - r.width / 2,
            dy = ev.clientY - r.top - r.height / 2;
          const rad = Math.PI / 180;
          const a = -1 * rad;
          const localX = dx * Math.cos(a) + dy * Math.sin(a) + r.width / 2;
          const localY = -dx * Math.sin(a) + dy * Math.cos(a) + r.height / 2;
          s.x = Math.max(4, Math.min(96, (localX / r.width) * 100));
          s.y = Math.max(3, Math.min(97, (localY / r.height) * 100));
          b.style.left = s.x + "%";
          b.style.top = s.y + "%";
        };
        b.addEventListener("pointermove", move);
        const stop = () => b.removeEventListener("pointermove", move);
        b.addEventListener("pointerup", stop, { once: true });
        b.addEventListener("pointercancel", stop, { once: true });
      });
      b.addEventListener("click", () => {
        selected = i;
        updateSelection();
      });
      layer.append(b);
    });
    updateSelection();
  }
  sizeInput.addEventListener("input", () => {
    if (!stickers[selected]) return;
    let n = Number(sizeInput.value);
    stickers[selected].size = n;
    sizeValue.textContent = n + "px";
    layer.children[selected].style.width = n + "px";
    layer.children[selected].style.height = n + "px";
  });
  remove.addEventListener("click", () => {
    if (selected < 0) return;
    stickers.splice(selected, 1);
    selected = -1;
    renderStickers();
  });
  $("clearStickers").addEventListener("click", () => {
    stickers = [];
    selected = -1;
    renderStickers();
  });
  document.querySelectorAll(".color-btn").forEach((b) =>
    b.addEventListener("click", () => {
      frameColor = b.dataset.color;
      paper.style.background = frameColor;
      document
        .querySelectorAll(".color-btn")
        .forEach((x) => x.classList.toggle("active", x === b));
    })
  );
  function renderPhotos() {
    photosEl.replaceChildren();
    for (let i = 0; i < 4; i++) {
      const d = document.createElement("div");
      d.className = "photo-slot";
      if (pics[i]) {
        let im = new Image();
        im.src = pics[i];
        im.alt = `${i + 1}번째 사진`;
        d.append(im);
      } else d.textContent = `✦ 0${i + 1} ✦`;
      photosEl.append(d);
    }
    shoot.disabled = !stream || busy || pics.length === 4;
    save.disabled = busy || pics.length !== 4;
  }
  start.addEventListener("click", async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia)
        throw Error("HTTPS 또는 localhost 필요");
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
        audio: false,
      });
      video.srcObject = stream;
      await video.play();
      start.disabled = true;
      status.textContent = "카메라 준비 완료!";
      renderPhotos();
    } catch (e) {
      status.textContent =
        "카메라 권한과 HTTPS 또는 localhost 연결을 확인해주세요.";
    }
  });
  shoot.addEventListener("click", async () => {
    if (!stream || busy || pics.length === 4) return;
    busy = true;
    let current = ++token;
    renderPhotos();
    for (let i = pics.length; i < 4; i++) {
      for (let n = 7; n >= 1; n--) {
        if (current !== token) return;
        count.hidden = false;
        count.textContent = n;
        status.textContent = `${i + 1}번째 사진 준비 중`;
        await sleep(1000);
      }
      if (current !== token) return;
      count.hidden = true;
      if (!video.videoWidth) {
        status.textContent = "카메라 영상이 없습니다.";
        break;
      }
      let c = document.createElement("canvas");
      c.width = 640;
      c.height = 400;
      let x = c.getContext("2d");
      x.translate(640, 0);
      x.scale(-1, 1);
      let k = Math.max(640 / video.videoWidth, 400 / video.videoHeight),
        w = video.videoWidth * k,
        h = video.videoHeight * k;
      x.drawImage(video, (640 - w) / 2, (400 - h) / 2, w, h);
      pics.push(c.toDataURL("image/jpeg", 0.94));
      renderPhotos();
      await sleep(350);
    }
    if (current !== token) return;
    busy = false;
    count.hidden = true;
    status.textContent =
      pics.length === 4
        ? "촬영 완료! 스티커를 꾸미고 저장하세요 ♡"
        : "촬영을 다시 시도해주세요.";
    renderPhotos();
  });
  $("retryPhoto").addEventListener("click", () => {
    token++;
    busy = false;
    count.hidden = true;
    pics = [];
    renderPhotos();
    status.textContent = "새로운 네컷을 찍어보세요.";
  });
  function readyImage(src) {
    return new Promise((resolve, reject) => {
      let im = new Image();
      im.onload = () => resolve(im);
      im.onerror = reject;
      im.src = src;
      if (im.complete && im.naturalWidth) resolve(im);
    });
  }
  function cover(ctx, im, x, y, w, h) {
    const k = Math.max(w / im.width, h / im.height),
      sw = w / k,
      sh = h / k;
    ctx.drawImage(
      im,
      (im.width - sw) / 2,
      (im.height - sh) / 2,
      sw,
      sh,
      x,
      y,
      w,
      h
    );
  }
  function contain(ctx, im, x, y, w, h) {
    const k = Math.min(w / im.width, h / im.height),
      dw = im.width * k,
      dh = im.height * k;
    ctx.drawImage(im, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }
  function positionWithin(element, ancestor) {
    let x = 0,
      y = 0,
      el = element;
    while (el && el !== ancestor) {
      x += el.offsetLeft;
      y += el.offsetTop;
      el = el.offsetParent;
    }
    return { x, y, w: element.offsetWidth, h: element.offsetHeight };
  }
  save.addEventListener("click", async () => {
    if (pics.length !== 4 || busy) return;
    save.disabled = true;
    status.textContent = "이미지를 저장하는 중이에요...";
    try {
      const W = paper.offsetWidth,
        H = paper.offsetHeight,
        scale = 3,
        canvas = $("exportCanvas");
      canvas.width = Math.round(W * scale);
      canvas.height = Math.round(H * scale);
      const c = canvas.getContext("2d");
      c.scale(scale, scale);
      const dark = ["#883d42", "#66745b"].includes(frameColor),
        ink = dark ? "#fff5e5" : "#57463e";
      // Same frame dimensions, border and padding as the live preview.
      c.fillStyle = frameColor;
      c.fillRect(0, 0, W, H);
      c.strokeStyle = "#c9bba5";
      c.lineWidth = 1;
      c.strokeRect(0.5, 0.5, W - 1, H - 1);
      c.fillStyle = ink;
      c.textAlign = "center";
      c.textBaseline = "middle";
      const head = document.querySelector(".film-header"),
        hp = positionWithin(head, paper);
      c.font = "10px Arial";
      c.fillText(head.textContent.trim(), hp.x + hp.w / 2, hp.y + hp.h / 2);
      for (let i = 0; i < 4; i++) {
        const im = await readyImage(pics[i]),
          s = photosEl.children[i],
          r = positionWithin(s, paper);
        c.save();
        c.beginPath();
        c.rect(r.x, r.y, r.w, r.h);
        c.clip();
        c.filter = "sepia(0.15) contrast(0.94)";
        cover(c, im, r.x, r.y, r.w, r.h);
        c.restore();
      }
      const foot = document.querySelector(".film-footer"),
        fp = positionWithin(foot, paper);
      c.fillStyle = ink;
      c.font = "italic 17px Georgia";
      c.fillText(foot.textContent.trim(), fp.x + fp.w / 2, fp.y + fp.h / 2);

    // 스티커 크기와 위치를 화면과 동일하게 저장
    for (const s of stickers) {

        let im = images[s.id];

        if (!im.complete || !im.naturalWidth) {
            im = await readyImage(assets[s.id]);
        }

        // 화면에 표시된 스티커 요소
        const stickerIndex = stickers.indexOf(s);
        const stickerElement = layer.children[stickerIndex];

        // 실제 화면에서 조절한 크기
        const stickerWidth = stickerElement.offsetWidth;
        const stickerHeight = stickerElement.offsetHeight;

        // 폴라로이드 내부 위치
        const x = (s.x / 100) * W;
        const y = (s.y / 100) * H;

        // 스티커 이미지 원본 비율 유지
        const ratio = Math.min(
            stickerWidth / im.naturalWidth,
            stickerHeight / im.naturalHeight
        );

        const drawWidth = im.naturalWidth * ratio;
        const drawHeight = im.naturalHeight * ratio;

        // 가운데 정렬
        const drawX = x - drawWidth / 2;
        const drawY = y - drawHeight / 2;

        // 화면과 동일한 크기로 저장
        c.drawImage(
            im,
            drawX,
            drawY,
            drawWidth,
            drawHeight
        );
    }
      // Draw the decorative paper tape also present on the website.
      const tape = document.querySelector(".tape");
      const tp = positionWithin(tape, paper);
      c.save();
      c.translate(W / 2, tp.y + tp.h / 2);
      c.rotate((-8 * Math.PI) / 180);
      c.fillStyle = "rgba(182,164,124,.60)";
      c.fillRect(-tp.w / 2, -tp.h / 2, tp.w, tp.h);
      c.restore();
      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = "vintage-christmas-polaroid.png";
      document.body.append(a);
      a.click();
      a.remove();
      status.textContent = "화면과 동일한 비율로 PNG 저장을 요청했어요 ♡";
    } catch (e) {
      console.error(e);
      status.textContent =
        "저장 실패: 이미지 경로와 브라우저 콘솔을 확인해주세요.";
    } finally {
      save.disabled = false;
    }
  });
  window.addEventListener("pagehide", () =>
    stream?.getTracks().forEach((t) => t.stop())
  );
  renderPhotos();
  renderStickers();
})();
