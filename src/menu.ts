export interface MenuItem {
  label: string;
  shortcut?: string;
  action: () => unknown;
  enabled?: () => boolean;
  /** Presente só em itens que são uma escolha; diz se é a atual. */
  checked?: () => boolean;
}

export interface Menu {
  label: string;
  /** Cada grupo é separado do seguinte por uma linha. */
  groups: MenuItem[][];
}

/** Barra de menus. `onClose` devolve o foco ao documento. */
export function createMenuBar(bar: HTMLElement, menus: Menu[], onClose: () => void) {
  let current = -1;

  const titles = menus.map(({ label }, i) => {
    const title = document.createElement("button");
    title.textContent = label;
    title.role = "menuitem";
    title.ariaHasPopup = "menu";
    title.ariaExpanded = "false";
    title.onclick = () => (current === i ? close() : open(i));
    // Com um menu aberto, basta passar o mouse para trocar.
    title.onmouseenter = () => {
      if (current >= 0 && current !== i) open(i);
    };
    return title;
  });

  const panels = menus.map(({ label }) => {
    const panel = document.createElement("div");
    panel.className = "menu";
    panel.role = "menu";
    panel.ariaLabel = label;
    panel.hidden = true;
    return panel;
  });

  bar.append(
    ...menus.map((_, i) => {
      const entry = document.createElement("div");
      entry.className = "menu-entry";
      entry.append(titles[i], panels[i]);
      return entry;
    }),
  );

  function open(index: number) {
    hide();
    current = index;
    // Montado a cada abertura, para refletir o estado do momento.
    panels[index].replaceChildren(
      ...menus[index].groups.flatMap((group, i) => {
        const items = group.map(createItem);
        return i ? [document.createElement("hr"), ...items] : items;
      }),
    );
    panels[index].hidden = false;
    titles[index].ariaExpanded = "true";
    titles[index].focus();
  }

  function hide() {
    if (current < 0) return;
    panels[current].hidden = true;
    titles[current].ariaExpanded = "false";
    current = -1;
  }

  function close() {
    hide();
    onClose();
  }

  function createItem({ label, shortcut, action, enabled, checked }: MenuItem) {
    const item = document.createElement("button");
    item.role = checked ? "menuitemradio" : "menuitem";
    if (checked) item.ariaChecked = String(checked());
    item.disabled = enabled ? !enabled() : false;
    const name = document.createElement("span");
    name.textContent = label;
    const keys = document.createElement("kbd");
    keys.textContent = shortcut ?? "";
    item.append(name, keys);
    item.onmouseenter = () => item.focus();
    item.onclick = () => {
      close();
      action();
    };
    return item;
  }

  bar.addEventListener("keydown", (e) => {
    if (current < 0) return;
    const items = [...panels[current].querySelectorAll<HTMLElement>("button:enabled")];
    const focused = items.indexOf(document.activeElement as HTMLElement);
    const { length } = menus;
    if (e.key === "Escape") close();
    else if (e.key === "ArrowDown") items[(focused + 1) % items.length]?.focus();
    else if (e.key === "ArrowUp") items.at(focused <= 0 ? -1 : focused - 1)?.focus();
    else if (e.key === "ArrowRight") open((current + 1) % length);
    else if (e.key === "ArrowLeft") open((current - 1 + length) % length);
    else return;
    e.preventDefault();
    e.stopPropagation();
  });
  addEventListener("pointerdown", (e) => {
    if (!bar.contains(e.target as Node)) hide();
  });
  addEventListener("blur", hide);
}
