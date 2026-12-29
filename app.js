(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  let people = [],
    mode = "tree",
    selected = null,
    zoom = 1,
    initialLevels = 2;
  const expanded = new Set();
  const byId = (id) => people.find((p) => p.id === id);
  const parents = (p) => (p.parents || []).map(byId).filter(Boolean);
  const children = (p) =>
    people.filter((x) => (x.parents || []).includes(p.id));
  const siblings = (p) =>
    people.filter(
      (x) =>
        x.id !== p.id &&
        (x.parents || []).some((id) => (p.parents || []).includes(id)),
    );
  const partners = (p) => (p.partners || []).map(byId).filter(Boolean);
  function extended(p, type) {
    let out = [];
    if (type === "aunts")
      out = parents(p).flatMap((x) =>
        siblings(x).flatMap((s) => [s, ...partners(s)]),
      );
    else out = parents(p).flatMap((x) => siblings(x).flatMap(children));
    return [...new Map(out.map((x) => [x.id, x])).values()];
  }
  function card(p) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "person";
    const avatar = document.createElement("span");
    avatar.className = "avatar";
    if (p.photo && /^(https?:\/\/|\.\/|photos\/)/i.test(p.photo)) {
      const img = document.createElement("img");
      img.src = p.photo;
      img.alt = "";
      img.loading = "lazy";
      img.onerror = () => {
        img.remove();
        avatar.textContent = "👤";
      };
      avatar.append(img);
    } else {
      avatar.textContent = "👤";
    }
    b.append(avatar);
    const strong = document.createElement("strong");
    strong.textContent = p.name;
    b.append(strong);
    if (p.location) {
      const small = document.createElement("small");
      small.textContent = p.location;
      b.append(small);
    }
    b.addEventListener("click", () => {
      selected = p.id;
      renderDetail();
    });
    return b;
  }
  function renderDetail() {
    const el = $("detail"),
      p = byId(selected);
    el.replaceChildren();
    if (!p) {
      el.classList.add("hidden");
      return;
    }
    el.classList.remove("hidden");
    const h = document.createElement("h2");
    h.textContent = p.name;
    el.append(h);
    if (p.notes) {
      const note = document.createElement("p");
      note.textContent = p.notes;
      el.append(note);
    }
    for (const [label, arr] of [
      ["Parents", parents(p)],
      ["Partners", partners(p)],
      ["Children", children(p)],
      ["Siblings", siblings(p)],
      ["Aunts and uncles", extended(p, "aunts")],
      ["Cousins", extended(p, "cousins")],
    ]) {
      if (!arr.length) continue;
      const row = document.createElement("p"),
        title = document.createElement("strong");
      title.textContent = label + ": ";
      row.append(title);
      arr.forEach((x) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = x.name;
        b.style.margin = "3px";
        b.addEventListener("click", () => {
          selected = x.id;
          renderDetail();
        });
        row.append(b);
      });
      el.append(row);
    }
  }
  function levels() {
    const depths = new Map();
    const visiting = new Set();
    function depth(p) {
      if (depths.has(p.id)) return depths.get(p.id);
      if (visiting.has(p.id)) return 0;
      visiting.add(p.id);
      const ps = parents(p);
      const d = ps.length ? 1 + Math.max(...ps.map(depth)) : 0;
      visiting.delete(p.id);
      depths.set(p.id, d);
      return d;
    }
    people.forEach(depth);
    const groups = [];
    people.forEach((p) => {
      const d = depths.get(p.id);
      (groups[d] ??= []).push(p);
    });
    const ordered = groups.filter(Boolean);
    for (let i = 1; i < ordered.length; i++) {
      const prev = ordered[i - 1];
      const rank = new Map(prev.map((p, j) => [p.id, j]));
      ordered[i].sort((a, b) => {
        const score = (p) => {
          const r = (p.parents || [])
            .map((id) => rank.get(id))
            .filter((x) => x !== undefined);
          return r.length ? Math.min(...r) : 9999;
        };
        return score(a) - score(b);
      });
    }
    return ordered;
  }
  function graph() {
    const wrapper = document.createElement("div");
    wrapper.className = "graph";
    const tools = document.createElement("div");
    tools.className = "graph-tools";
    const hint = document.createElement("span");
    hint.textContent =
      "Expand a branch (+), zoom, or drag the tree to explore.";
    tools.append(hint);
    const levelLabel = document.createElement("label");
    levelLabel.textContent = "Initially show levels: ";
    const levelSelect = document.createElement("select");
    levelSelect.setAttribute("aria-label", "Initially visible generations");
    for (let n = 1; n <= Math.max(10, levels().length); n++) {
      const o = new Option(String(n), String(n));
      levelSelect.add(o);
    }
    levelSelect.value = String(initialLevels);
    levelSelect.addEventListener("change", () => {
      initialLevels = Number(levelSelect.value);
      expanded.clear();
      render();
    });
    levelLabel.append(levelSelect);
    tools.append(levelLabel);
    const viewport = document.createElement("div");
    viewport.className = "graph-viewport";
    const canvas = document.createElement("div");
    canvas.className = "graph-canvas";
    const inner = document.createElement("div");
    inner.className = "graph-inner";
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.classList.add("connectors");
    svg.setAttribute("aria-hidden", "true");
    inner.append(svg);
    const nodes = new Map();
    const groups = levels();
    const visible = new Set();
    for (let i = 0; i < groups.length; i++)
      for (const p of groups[i]) {
        const ps = parents(p);
        if (
          i < initialLevels ||
          ps.some((x) => visible.has(x.id) && expanded.has(x.id))
        )
          visible.add(p.id);
      }
    for (const [generationIndex, group] of groups.entries()) {
      const row = document.createElement("div");
      row.className = "generation";
      for (const p of group) {
        if (!visible.has(p.id)) continue;
        const wrap = document.createElement("div");
        wrap.className = "node-wrap";
        const el = card(p);
        nodes.set(p.id, el);
        wrap.append(el);
        const kids = children(p);
        if (kids.length && generationIndex >= initialLevels - 1) {
          const toggle = document.createElement("button");
          toggle.type = "button";
          toggle.className = "branch-toggle";
          const isOpen = expanded.has(p.id);
          toggle.textContent =
            (isOpen ? "− Collapse" : "+ Expand") + " (" + kids.length + ")";
          toggle.setAttribute("aria-expanded", String(isOpen));
          toggle.setAttribute(
            "aria-label",
            (isOpen ? "Collapse" : "Expand") + " descendants of " + p.name,
          );
          toggle.addEventListener("click", () => {
            if (isOpen) expanded.delete(p.id);
            else expanded.add(p.id);
            render();
          });
          wrap.append(toggle);
        }
        row.append(wrap);
      }
      if (row.children.length) inner.append(row);
    }
    canvas.append(inner);
    viewport.append(canvas);
    wrapper.append(tools, viewport);
    function setZoom(z) {
      zoom = Math.max(0.4, Math.min(2, z));
      inner.style.zoom = zoom;
      const label = tools.querySelector(".zoom-label");
      if (label) label.textContent = Math.round(zoom * 100) + "%";
      requestAnimationFrame(draw);
    }
    function control(label, fn) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      b.addEventListener("click", fn);
      tools.append(b);
    }
    control("−", () => setZoom(zoom - 0.15));
    const zoomLabel = document.createElement("span");
    zoomLabel.className = "zoom-label";
    tools.append(zoomLabel);
    control("+", () => setZoom(zoom + 0.15));
    control("Reset", () => {
      setZoom(1);
      viewport.scrollTo({ left: 0, top: 0 });
    });
    control("Expand all", () => {
      people.forEach((p) => expanded.add(p.id));
      render();
    });
    control("Collapse", () => {
      expanded.clear();
      render();
    });
    let start = null;
    viewport.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button")) return;
      start = {
        x: e.clientX,
        y: e.clientY,
        left: viewport.scrollLeft,
        top: viewport.scrollTop,
      };
      viewport.setPointerCapture(e.pointerId);
    });
    viewport.addEventListener("pointermove", (e) => {
      if (!start) return;
      viewport.scrollLeft = start.left - (e.clientX - start.x);
      viewport.scrollTop = start.top - (e.clientY - start.y);
    });
    for (const ev of ["pointerup", "pointercancel", "lostpointercapture"])
      viewport.addEventListener(ev, () => (start = null));
    function draw() {
      if (!inner.isConnected) return;
      const w = inner.scrollWidth,
        h = inner.scrollHeight;
      svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
      svg.setAttribute("preserveAspectRatio", "none");
      svg.style.width = w + "px";
      svg.style.height = h + "px";
      svg.replaceChildren();
      const base = inner.getBoundingClientRect();
      const point = (el, side) => {
        const r = el.getBoundingClientRect();
        return {
          x: (r.left - base.left + r.width / 2) / zoom,
          y: ((side === "bottom" ? r.bottom : r.top) - base.top) / zoom,
        };
      };
      const add = (d) => {
        const path = document.createElementNS(
          "http://www.w3.org/2000/svg",
          "path",
        );
        path.setAttribute("d", d);
        svg.append(path);
      };
      for (let gi = 0; gi < groups.length - 1; gi++) {
        const row = groups[gi].filter((p) => nodes.has(p.id)),
          next = groups[gi + 1].filter((p) => nodes.has(p.id));
        for (let pi = 0; pi < row.length; pi++) {
          const parent = row[pi],
            source = nodes.get(parent.id);
          const kids = next.filter((c) =>
            (c.parents || []).includes(parent.id),
          );
          if (!kids.length) continue;
          const a = point(source, "bottom"),
            points = kids.map((c) => point(nodes.get(c.id), "top"));
          const minY = Math.min(...points.map((pt) => pt.y));
          const gap = minY - a.y;
          const mid =
            a.y + Math.min(gap * 0.72, Math.max(15, gap * 0.28 + pi * 7));
          const xs = points.map((pt) => pt.x);
          const left = Math.min(a.x, ...xs),
            right = Math.max(a.x, ...xs);
          add(`M ${a.x} ${a.y} V ${mid}`);
          if (left !== right) add(`M ${left} ${mid} H ${right}`);
          for (const pt of points) add(`M ${pt.x} ${mid} V ${pt.y}`);
        }
      }
    }
    setZoom(zoom);
    return wrapper;
  }
  function render() {
    const v = $("view");
    v.replaceChildren();
    const q = $("search").value.trim().toLocaleLowerCase(),
      found = people.filter((p) => p.name.toLocaleLowerCase().includes(q));
    if (!found.length) {
      v.textContent = "No matching family members.";
      return;
    }
    if (mode === "tree" && !q) v.append(graph());
    else {
      const wrap = document.createElement("div");
      wrap.className = "network";
      found.forEach((p) => wrap.append(card(p)));
      v.append(wrap);
    }
    renderDetail();
  }
  function setMode(m) {
    mode = m;
    $("treeBtn").setAttribute("aria-pressed", String(m === "tree"));
    $("networkBtn").setAttribute("aria-pressed", String(m === "network"));
    render();
  }
  $("treeBtn").addEventListener("click", () => setMode("tree"));
  $("networkBtn").addEventListener("click", () => setMode("network"));
  $("search").addEventListener("input", render);
  fetch("./data.json")
    .then((r) => {
      if (!r.ok) throw Error("Could not load data.json");
      return r.json();
    })
    .then((d) => {
      if (!Array.isArray(d.people)) throw Error("Invalid data");
      people = d.people;
      render();
    })
    .catch((e) => {
      $("view").textContent =
        e.message +
        ". Publish index.html, app.js and data.json together, or use a local web server.";
    });
})();
