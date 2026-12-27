const searchKey = value => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

export function mountDepartmentPicker(root, copy) {
  const input = root.querySelector('[role=combobox]');
  const selection = root.querySelector('[name=department]');
  const context = root.querySelector('[data-department-context]');
  const dropdown = root.querySelector('[data-department-dropdown]');
  const list = root.querySelector('[role=listbox]');
  const empty = root.querySelector('[data-no-departments]');
  let catalog = [];
  let matches = [];
  let active = -1;

  function validate() {
    const valid = !input.value || Boolean(selection.value);
    const needsMajor = !valid && catalog.some(entry => entry.hasMajors && entry.label === input.value.trim());
    const message = copy()[needsMajor ? 'departmentMajorRequired' : 'departmentInvalid'];
    input.setCustomValidity(valid ? '' : message);
    if (!selection.value) {
      context.textContent = needsMajor ? message : '';
      context.hidden = !needsMajor;
    }
  }

  function close() {
    dropdown.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }

  function show(query = input.value) {
    active = -1;
    const terms = query.trim().split(/\s+/).map(searchKey).filter(Boolean);
    matches = catalog.filter(entry => !entry.hasMajors && terms.every(term => entry.search.includes(term)));
    list.replaceChildren(...matches.map(({ label, location }, index) => {
      const row = document.createElement('li');
      row.id = 'application-department-option-' + index;
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', 'false');
      row.dataset.departmentIndex = index;
      row.textContent = label;
      const meta = document.createElement('span');
      meta.textContent = location;
      row.append(meta);
      return row;
    }));
    empty.hidden = matches.length > 0;
    list.hidden = matches.length === 0;
    dropdown.hidden = false;
    input.setAttribute('aria-expanded', String(matches.length > 0));
    input.removeAttribute('aria-activedescendant');
    list.scrollTop = 0;
  }

  function setContext(entry) {
    selection.value = entry?.name ?? '';
    context.textContent = entry?.location ?? '';
    context.hidden = !entry;
  }

  function setSelection(entry, query = '') {
    setContext(entry?.hasMajors ? undefined : entry);
    input.value = entry?.label ?? query;
    validate();
  }

  function choose(index) {
    if (!matches[index]) return;
    setSelection(matches[index]);
    close();
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  input.addEventListener('input', () => {
    setContext(undefined);
    validate();
    show();
  });
  input.addEventListener('focus', () => {
    if (!input.value || input.validationMessage) show();
  });
  input.addEventListener('click', () => { if (dropdown.hidden) show(); });
  input.addEventListener('blur', close);
  input.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'Escape' && !dropdown.hidden) {
      event.preventDefault();
      close();
    } else if (event.key === 'Enter' && !dropdown.hidden) {
      event.preventDefault();
      if (active !== -1) choose(active);
      else if (matches.length === 1) choose(0);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (dropdown.hidden) show(input.validationMessage ? input.value : '');
      if (!matches.length) return;
      list.children[active]?.setAttribute('aria-selected', 'false');
      const step = event.key === 'ArrowDown' ? 1 : -1;
      active = active === -1 ? (step === 1 ? 0 : matches.length - 1) :
        (active + step + matches.length) % matches.length;
      const option = list.children[active];
      option.setAttribute('aria-selected', 'true');
      input.setAttribute('aria-activedescendant', option.id);
      option.scrollIntoView({ block: 'nearest' });
    }
  });
  list.addEventListener('mousedown', event => event.preventDefault());
  list.addEventListener('click', event => {
    const option = event.target.closest('[data-department-index]');
    if (option) choose(Number(option.dataset.departmentIndex));
  });

  return {
    populate(departments, selectedName, query) {
      catalog = departments.map(({ name, label = name, campus, college, aliases, division, hasMajors }) => ({
        name, label, hasMajors, location: [campus, college, division].filter(Boolean).join(' · '),
        search: searchKey([name, college, campus, aliases].join(' ')),
      }));
      const entry = catalog.find(option => option.name === selectedName);
      setSelection(entry, query || selectedName || '');
    },
    get query() { return input.value; },
    validate,
  };
}
