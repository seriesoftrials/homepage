import { mountDepartmentPicker } from './application-department.js';

function formatPhone(value) {
  const number = value.trim().replace(/[()\s-]/g, '');
  if (!/^\+?[0-9]*$/.test(number)) return value;
  if (!number.startsWith('01') || number.length <= 3) return number;
  const middleEnd = !number.startsWith('010') && number.length === 10 ? 6 : 7;
  return [number.slice(0, 3), number.slice(3, middleEnd), number.slice(middleEnd)].filter(Boolean).join('-');
}

function formatPhoneInput(event) {
  if (event.isComposing) return;
  const field = event.currentTarget;
  const original = field.value;
  const formatted = formatPhone(original);
  if (original === formatted) return;
  const caret = field.selectionStart ?? original.length;
  let digitsAhead = original.slice(0, caret).replace(/\D/g, '').length;
  let position = formatted.startsWith('+') && caret > 0 ? 1 : 0;
  while (digitsAhead > 0 && position < formatted.length) {
    if (/[0-9]/.test(formatted[position])) digitsAhead--;
    position++;
  }
  if (event.inputType === 'deleteContentForward' && formatted[position] === '-') position++;
  field.value = formatted;
  field.setSelectionRange(position, position);
}

// Keep unsubmitted fields in the current tab only. An edit draft is restored
// only after the server verifies the scoped edit cookie for that address.
function tabDrafts(cohort) {
  const prefix = 'serial-application:' + cohort + ':';
  let available = true;
  return {
    get available() { return available; },
    get(key) {
      try { return JSON.parse(sessionStorage.getItem(prefix + key)); }
      catch { available = false; return null; }
    },
    set(key, value) {
      try {
        if (value === null) sessionStorage.removeItem(prefix + key);
        else sessionStorage.setItem(prefix + key, JSON.stringify(value));
        available = true;
      } catch { available = false; }
      return available;
    },
  };
}

const questionCopyKeys = {
  motivation: 'applicationMotivation',
  initiative: 'applicationInitiative',
  validation: 'applicationValidation',
  additional: 'applicationAdditional',
};

export function mountApplication(cohort, copy, koreanCopy) {
  const section = document.querySelector('#application-form');
  if (!section) return;
  const find = selector => document.querySelector(selector);
  const form = find('[data-entry]');
  const departmentPicker = mountDepartmentPicker(find('[data-department-picker]'), copy);
  const fields = form.querySelector('fieldset');
  const questions = find('[data-answers]');
  const surveyDetails = Array.from(form.querySelectorAll('[data-survey-detail]'), section => ({
    source: section.dataset.surveyDetail, section, input: section.querySelector('input'),
  }));
  const legacySurveyOptions = form.querySelectorAll('[data-legacy-survey-source]');
  const { phone: phoneField, surveySource } = form.elements;
  const formatFields = [form.elements.studentNumber, phoneField, form.elements.email];
  const submit = form.querySelector('[type=submit]');
  const status = find('[data-application-status]');
  const draftStatus = find('[data-draft-status]');
  const draftToast = find('[data-draft-toast]');
  const retry = find('[data-check-again]');
  const editLink = find('[data-edit-link]');
  const reverify = find('[data-reverify]');
  const verify = find('[data-verify]');
  const verifyButton = verify?.querySelector('[type=submit]');
  const resend = find('[data-resend]');
  const back = find('[data-back]');
  const success = find('[data-submitted]');
  const drafts = tabDrafts(cohort);
  const endpoint = '/api/applications/' + cohort;
  let mode = verify ? 'verify' : 'create';
  let state = 'checking';
  let schema, feedback, authFeedback, result, editEmail;
  let checking = false, pending = false, sent = false, initialized = false;
  let draftToastKey, draftToastTimer;

  function syncDraftToast() {
    const message = copy()[draftToastKey] ?? '';
    if (draftToast.textContent !== message) draftToast.textContent = message;
  }

  function syncLanguage() {
    const labels = copy();
    departmentPicker.validate();
    status.textContent = state === 'accepting' ? '' : labels[state];
    submit.textContent = labels[pending ? 'submitting' : mode === 'edit' ? 'saveChanges' : 'submitApplication'];
    if (verify) {
      verifyButton.textContent = labels[pending ? 'processing' : sent ? 'verify' : 'sendCode'];
      find('[data-code-message]').textContent = labels[authFeedback] ?? '';
    }
    find('[data-form-message]').textContent = labels[feedback] ?? '';
    draftStatus.hidden = drafts.available || form.hidden || section.hidden;
    draftStatus.textContent = draftStatus.hidden ? '' : labels.noDraft;
    syncDraftToast();
    find('[data-i18n="emailHelp"]').textContent = labels[mode === 'edit' ? 'verifiedEmail' : 'emailHelp'];
    success.textContent = labels[result] ?? '';
    for (const prompt of questions.querySelectorAll('[data-label]')) {
      const title = labels[prompt.dataset.copyKey] ?? prompt.dataset.label;
      const answer = prompt.nextElementSibling;
      prompt.textContent = title;
      answer.setCustomValidity(answer.value.length > answer.maxLength
        ? labels.answerTooLong.replace('{limit}', answer.maxLength) : '');
    }
  }

  function render() {
    const open = state === 'accepting';
    status.hidden = open;
    retry.hidden = state !== 'unavailable';
    retry.disabled = checking;
    section.hidden = !open;
    if (editLink) editLink.hidden = !open || (mode !== 'complete' && feedback !== 'duplicate');
    form.hidden = mode !== 'create' && mode !== 'edit';
    if (verify) verify.hidden = mode !== 'verify';
    success.hidden = mode !== 'complete';
    form.elements.email.readOnly = mode === 'edit';
    fields.disabled = pending;
    submit.disabled = !open || pending || checking || feedback === 'expired';
    if (verify) {
      reverify.hidden = feedback !== 'expired';
      verify.elements.email.readOnly = sent;
      find('[data-code-field]').hidden = resend.hidden = back.hidden = !sent;
      verify.elements.code.disabled = !sent || pending;
      verifyButton.disabled = resend.disabled = back.disabled = pending || checking;
    }
    syncLanguage();
  }

  function syncSurvey() {
    for (const label of legacySurveyOptions) {
      const option = label.querySelector('input');
      label.hidden = option.disabled = !option.checked;
    }
    for (const { source, section, input } of surveyDetails) {
      const selected = source === surveySource.value;
      section.hidden = input.disabled = !selected;
      input.required = selected;
    }
  }

  function values() {
    const { name, email, phone, consent, department, studentNumber } = form.elements;
    const answers = Object.fromEntries(Array.from(questions.querySelectorAll('textarea'), field => [field.name, field.value]));
    const surveyDetail = surveyDetails.find(detail => detail.source === surveySource.value);
    return { name: name.value, email: email.value, phone: formatPhone(phone.value), consent: consent.checked, answers,
      department: department.value.trim(), studentNumber: studentNumber.value.trim(),
      surveySource: surveySource.value || null,
      surveyOther: surveyDetail?.input.value ?? null,
      revision: schema.revision };
  }

  function canSaveDraft() {
    return schema && !pending && !form.hidden && !section.hidden;
  }

  function saveDraft() {
    if (!canSaveDraft()) return;
    const saved = drafts.set(mode, { ...values(), departmentQuery: departmentPicker.query, updatedAt: schema.updatedAt });
    syncLanguage();
    return saved;
  }

  function saveDraftWithShortcut(event) {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey ||
        !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 's' || !canSaveDraft()) return;
    event.preventDefault();
    if (event.repeat) return;
    clearTimeout(draftToastTimer);
    draftToastKey = 'draftSaving';
    const saved = saveDraft();
    draftToastTimer = setTimeout(() => {
      draftToastKey = saved ? 'draftSavedToast' : 'noDraft';
      syncDraftToast();
      draftToastTimer = setTimeout(() => {
        draftToastKey = undefined;
        syncDraftToast();
      }, 3000);
    }, 350);
  }

  function populate(data = {}) {
    for (const key of ['name', 'email', 'phone', 'studentNumber']) form.elements[key].value = data[key] ?? '';
    departmentPicker.populate(schema.departments ?? [], data.department, data.departmentQuery);
    form.elements.phone.value = formatPhone(form.elements.phone.value);
    for (const option of surveySource) option.checked = option.value === data.surveySource;
    for (const { source, input } of surveyDetails) {
      input.value = source === data.surveySource ? (data.surveyOther ?? '') : '';
    }
    syncSurvey();
    for (const input of formatFields) showFormatError(input, false);
    form.elements.consent.checked = !!data.consent && data.revision === schema.revision;
    questions.replaceChildren();
    for (const question of schema.questions) {
      const label = document.createElement('label');
      const prompt = document.createElement('span');
      prompt.dataset.label = question.label;
      prompt.classList.toggle('application-required', question.required);
      const copyKey = questionCopyKeys[question.id];
      if (question.label === koreanCopy[copyKey]) prompt.dataset.copyKey = copyKey;
      if (question.id === 'motivation' && question.label === '지원 동기') prompt.dataset.copyKey = 'motivation';
      const answer = document.createElement('textarea');
      answer.name = question.id;
      answer.required = question.required;
      answer.rows = 8;
      answer.maxLength = schema.answerMaxLength ?? 500;
      answer.value = data.answers?.[question.id] ?? '';
      const count = document.createElement('span');
      count.className = 'answer-count';
      count.setAttribute('aria-hidden', 'true');
      const updateCount = () => { count.textContent = answer.value.length + ' / ' + answer.maxLength; };
      updateCount();
      answer.addEventListener('input', updateCount);
      label.append(prompt, answer, count);
      questions.append(label);
    }
    if (data.revision && data.revision !== schema.revision) feedback = 'changed';
  }

  async function post(body) {
    const response = await fetch(endpoint, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
      cache: 'no-store', signal: AbortSignal.timeout(15000),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    return data;
  }

  function showEditor({ form: current, application }) {
    const draft = drafts.get('edit');
    const matching = draft?.email === application.email && draft.updatedAt === application.updatedAt;
    mode = 'edit';
    feedback = undefined;
    editEmail = application.email;
    schema = { ...current, updatedAt: application.updatedAt };
    if (!matching) drafts.set('edit', null);
    drafts.set('editing', editEmail);
    populate(matching ? draft : application);
    verify.reset();
    sent = false;
  }

  function showVerification(email, reason) {
    mode = 'verify';
    authFeedback = reason;
    sent = false;
    verify.reset();
    verify.elements.email.value = email ?? '';
    render();
    verify.querySelector('h2').focus();
  }

  async function restore() {
    const email = verify && drafts.get('editing');
    if (email) {
      try { showEditor(await post({ action: 'resume', email })); }
      catch (error) {
        if (error.message === 'closed') state = 'paused';
        else showVerification(email, error.message === 'expired' ? 'expired' : 'authFailed');
      }
      return;
    }
    if (verify) return;
    const draft = drafts.get('create');
    populate(draft ?? {});
  }

  async function refresh() {
    if (checking || pending) return;
    checking = true;
    render();
    try {
      const response = await fetch(endpoint, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
      const data = await response.json();
      if (!response.ok || data.cohort !== cohort || typeof data.open !== 'boolean') throw new Error();
      state = data.open ? 'accepting' : 'paused';
      if (data.open && !initialized) {
        schema = data;
        await restore();
        initialized = true;
      } else if (data.open && data.revision !== schema.revision) {
        const draft = { ...values(), departmentQuery: departmentPicker.query };
        schema = { ...data, updatedAt: schema.updatedAt };
        populate(draft);
      }
    } catch {
      state = 'unavailable';
    } finally {
      checking = false;
      render();
    }
  }

  async function authenticate(send) {
    if (pending || checking || state !== 'accepting') return;
    pending = true;
    authFeedback = undefined;
    const email = verify.elements.email.value.trim();
    const code = verify.elements.code.value.trim();
    render();
    try {
      if (send) {
        await post({ action: 'request-code', email });
        sent = true;
        verify.elements.code.value = '';
        authFeedback = 'codeSent';
      } else {
        showEditor(await post({ action: 'verify-code', email, code }));
      }
    } catch (error) {
      if (error.message === 'closed') state = 'paused';
      authFeedback = error.message === 'invalid_code' ? 'verificationFailed' :
        error.message === 'rate_limited' ? 'rateLimited' : 'authFailed';
    } finally {
      pending = false;
      render();
      if (mode === 'edit') find('#form-title').focus();
      else if (sent) verify.elements.code.focus();
    }
  }

  function hasFormatError(input) {
    const { patternMismatch, typeMismatch } = input.validity;
    return input.willValidate && (patternMismatch || typeMismatch);
  }

  function showFormatError(input, show) {
    document.getElementById(input.getAttribute('aria-errormessage')).hidden = !show;
    if (show) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }

  function guardPhoneLength(event, inserted) {
    if (!inserted) return;
    const { value, selectionStart, selectionEnd } = phoneField;
    const next = value.slice(0, selectionStart) + inserted + value.slice(selectionEnd);
    const maxDigits = next.trimStart().startsWith('+') ? 15 : 11;
    if (next.replace(/\D/g, '').length <= maxDigits) return;
    event.preventDefault();
    showFormatError(phoneField, true);
  }

  phoneField.addEventListener('beforeinput', event => {
    if (!event.isComposing && event.cancelable) guardPhoneLength(event, event.data);
  });
  phoneField.addEventListener('paste', event => guardPhoneLength(event, event.clipboardData?.getData('text/plain')));
  phoneField.addEventListener('input', formatPhoneInput);
  phoneField.addEventListener('change', () => { phoneField.value = formatPhone(phoneField.value); });
  for (const input of formatFields) {
    const validate = () => showFormatError(input, hasFormatError(input));
    input.addEventListener('blur', validate);
    input.addEventListener('invalid', () => { if (hasFormatError(input)) validate(); });
    input.addEventListener('input', () => { if (input.hasAttribute('aria-invalid')) validate(); });
  }
  for (const option of surveySource) option.addEventListener('change', syncSurvey);
  form.addEventListener('input', saveDraft);
  form.addEventListener('change', saveDraft);
  document.addEventListener('keydown', saveDraftWithShortcut);
  retry.addEventListener('click', refresh);
  window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
  if (verify) {
    reverify.addEventListener('click', () => showVerification(editEmail));
    verify.addEventListener('submit', event => {
      event.preventDefault();
      authenticate(!sent);
    });
    resend.addEventListener('click', () => authenticate(true));
    back.addEventListener('click', () => showVerification(verify.elements.email.value));
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled || !form.reportValidity()) return;
    const body = values();
    if (mode === 'edit') {
      body.email = editEmail;
      body.action = 'update';
    }
    pending = true;
    feedback = undefined;
    render();
    try {
      const data = await post(body);
      if (!data.ok) throw new Error();
      result = mode === 'edit' ? 'updated' : 'submitted';
      drafts.set(mode, null);
      if (mode === 'edit') drafts.set('editing', null);
      if (drafts.get('create')?.email?.trim().toLowerCase() === body.email.trim().toLowerCase()) drafts.set('create', null);
      mode = 'complete';
      form.reset();
      syncSurvey();
      questions.replaceChildren();
    } catch (error) {
      if (error.message === 'closed') state = 'paused';
      feedback = ({ changed: 'changed', duplicate: 'duplicate', invalid_fields: 'invalid',
        invalid_student_details: 'studentDetailsInvalid',
        rate_limited: 'rateLimited', expired: 'expired' })[error.message] || 'failed';
    } finally {
      pending = false;
      if (feedback === 'changed') await refresh();
      render();
      if (mode === 'complete') success.focus();
    }
  });
  refresh();
  return { syncLanguage };
}
