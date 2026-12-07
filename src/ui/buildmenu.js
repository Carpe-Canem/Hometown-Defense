// The sheet over the bottom bar for the selected position: build, or upgrade and sell.
// `model` is what menuFor returns.

const FRAMES = {
  build: '<div class="choices"></div>',
  defense: `
    <div class="choices">
      <button type="button" class="upgrade"></button>
      <button type="button" class="sell"></button>
    </div>
  `,
};

const OPTION = '<span class="name"></span><span class="cost"></span><span class="note"></span>';

export function createBuildMenu(root, { onBuild, onUpgrade, onSell, onClose }) {
  const sheet = document.createElement('div');
  sheet.className = 'sheet';
  sheet.hidden = true;
  sheet.innerHTML = '<div class="sheet-top"><h2></h2><button type="button" class="close" aria-label="Close">✕</button></div><div class="body"></div>';
  root.append(sheet);
  const title = sheet.querySelector('h2');
  const body = sheet.querySelector('.body');
  sheet.querySelector('.close').addEventListener('click', () => onClose());

  // The toast and the credit line sit above whatever height the sheet takes.
  const lift = () => {
    if (sheet.hidden) document.body.style.removeProperty('--sheet-h');
    else document.body.style.setProperty('--sheet-h', `${sheet.offsetHeight}px`);
  };
  const observer = new ResizeObserver(lift);
  observer.observe(sheet);

  let kind = null;
  // The buttons are made once for each kind and then only changed, so a press is never lost
  // to money arriving at the same moment.
  const frame = (model) => {
    if (kind === model.kind) return;
    kind = model.kind;
    body.innerHTML = FRAMES[kind];
    if (kind === 'build') {
      for (const { type } of model.options) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'option';
        button.dataset.type = type;
        button.innerHTML = OPTION;
        button.addEventListener('click', () => onBuild(type));
        body.firstElementChild.append(button);
      }
    } else {
      body.querySelector('.upgrade').addEventListener('click', () => onUpgrade());
      body.querySelector('.sell').addEventListener('click', () => onSell());
    }
  };

  return {
    show(model) {
      frame(model);
      if (model.kind === 'build') {
        title.textContent = 'Build';
        for (const option of model.options) {
          const button = body.querySelector(`[data-type="${option.type}"]`);
          button.disabled = !option.can;
          button.querySelector('.name').textContent = option.name;
          button.querySelector('.note').textContent = option.note;
          button.querySelector('.cost').textContent = `$${option.cost}`;
        }
      } else {
        title.textContent = `${model.name} · Level ${model.level} of ${model.maxLevel}`;
        const upgrade = body.querySelector('.upgrade');
        upgrade.textContent = model.upgrade ? `Upgrade $${model.upgrade.cost}` : 'Top level';
        upgrade.disabled = !model.upgrade?.can;
        upgrade.classList.toggle('short', Boolean(model.upgrade && !model.upgrade.can));
        body.querySelector('.sell').textContent = `Sell +$${model.sell}`;
      }
      sheet.hidden = false;
      lift();
    },
    hide() {
      sheet.hidden = true;
      lift();
    },
    isOpen: () => !sheet.hidden,
    destroy() {
      observer.disconnect();
      sheet.remove();
      document.body.style.removeProperty('--sheet-h');
    },
  };
}
