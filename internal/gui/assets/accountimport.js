export function resumeWorkspaceImport() {
  if (signing || editing) return;
  api("signin/workspaces").then((st) => {
    if (!st?.id || view !== "providers" || signing || editing) return;
    signing = st;
    editing = providers.providers.find((p) => p.account?.agent === "codex")?.id ?? null;
    adding = !editing;
    renderProviders();
    followSignIn(st.id);
  }).catch(() => {});
}

export function drawWorkspaces(box, flow, { el, t, api, cancel }) {
  const workspaces = flow.workspaces || [];
  const busy = flow.state === "importing_workspaces";
  const heading = el("span", "n", t("Codex workspaces"));
  const attempted = workspaces.filter(({ status }) => status);
  const finished = attempted.filter(({ status }) => status !== "pending").length;
  const failed = attempted.filter(({ status }) => status === "failed").length;
  const progress = el("div", "workspace-progress");
  if (attempted.length) {
    const label = t("Processed {done}/{total}", { done: finished, total: attempted.length });
    const bar = el("progress");
    bar.max = attempted.length;
    bar.value = finished;
    bar.setAttribute("aria-label", label);
    progress.setAttribute("role", "status");
    progress.append(el("span", "s", label + (failed ? " · " + t("{n} workspaces failed", { n: failed }) : "")), bar);
  }
  const message = el("span", "s why", flow.error ? t("Workspace discovery or import failed.") + " " + flow.error : "");
  message.setAttribute("role", "status");
  const form = el("form");
  const options = el("div", "workspace-choices");
  const all = el("input");
  all.type = "checkbox";
  const allLabel = el("label", "s");
  allLabel.append(all, " ", t("Select all"));
  const confirm = el("button", "text primary", t(busy ? "Importing workspaces…" : "Import"));
  confirm.type = "submit";
  const importAll = el("button", "text primary", t("Import all workspaces"));
  importAll.type = "button";
  importAll.onclick = () => submit(choices.map(({ id }) => id));
  const close = el("button", "text", t(attempted.length && !busy ? "Done" : "Cancel"));
  close.type = "button";
  close.onclick = cancel;
  const choices = [];
  for (const [index, workspace] of workspaces.entries()) {
    const label = el("label", "s");
    const check = el("input");
    check.type = "checkbox";
    const kept = workspace.status === "added" || workspace.status === "exists" || workspace.status === "verified";
    check.checked = !kept && (flow.workspaceSelection?.has(workspace.accountId) ?? (workspace.current || workspace.status === "failed"));
    check.disabled = busy || kept;
    const state = { added: "Added", exists: "Already in magpie", failed: "Not added", verified: "Verified", pending: "Waiting…" }[workspace.status];
    const number = el("span", "account-number", String(index + 1));
    number.setAttribute("aria-hidden", "true");
    label.append(check, number, workspace.name, state ? " · " + t(state) : "");
    const line = el("div", "workspace-choice");
    line.append(label);
    if (!busy && workspace.status === "failed") {
      const retry = el("button", "text", t("Try again"));
      retry.type = "button";
      retry.onclick = () => submit([workspace.accountId]);
      line.append(retry);
    }
    if (workspace.error) line.append(el("div", "s why", workspace.error));
    options.append(line);
    if (!kept) choices.push({ check, id: workspace.accountId });
  }
  function update() {
    flow.workspaceSelection = new Set(choices.filter(({ check }) => check.checked).map(({ id }) => id));
    const checked = flow.workspaceSelection.size;
    all.checked = !!checked && checked === choices.length;
    all.indeterminate = checked > 0 && checked < choices.length;
    confirm.disabled = posting || busy || checked === 0;
    importAll.disabled = posting || busy;
  }
  all.disabled = busy || choices.length === 0;
  all.onchange = () => {
    for (const { check } of choices) check.checked = all.checked;
    update();
  };
  options.onchange = update;
  let posting = false;
  async function submit(ids) {
    if (posting || busy) return;
    posting = true;
    update();
    try {
      await api("signin/" + flow.id + "/workspaces", { accountIDs: ids });
    } catch (err) {
      message.textContent = err.message;
      posting = false;
      update();
    }
  }
  form.onsubmit = (event) => {
    event.preventDefault();
    if (!confirm.disabled) submit(choices.filter(({ check }) => check.checked).map(({ id }) => id));
  };
  update();
  if (choices.length > 1) form.append(allLabel);
  const actions = el("div", "acts");
  actions.append(close, confirm);
  if (!busy && choices.length > 1) {
    confirm.classList.remove("primary");
    actions.append(importAll);
  }
  form.append(options, actions);
  const title = el("div", "tt");
  title.append(heading, progress, message, form);
  box.append(title);
  options.scrollTop = flow.workspaceScroll || 0;
  options.onscroll = () => { flow.workspaceScroll = options.scrollTop; };
  if (!busy && !flow.workspaceShown) requestAnimationFrame(() => {
    if (!box.isConnected || flow.workspaceShown) return;
    flow.workspaceShown = true;
    box.scrollIntoView({ block: "nearest", inline: "nearest" });
  });
}
