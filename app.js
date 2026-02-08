const LS_KEY = "budget_app_v1";

function loadState() {
  const raw = localStorage.getItem(LS_KEY);
  if (!raw) {
    return {
      categories: ["Salariu", "Mâncare", "Țigări", "Transport", "Utilități"],
      transactions: []
    };
  }
  try {
    return JSON.parse(raw);
  } catch {
    return { categories: ["Salariu"], transactions: [] };
  }
}

function saveState(state) {
  localStorage.setItem(LS_KEY, JSON.stringify(state));
}

function fmtMoney(n) {
  const v = Number(n || 0);
  return v.toLocaleString("ro-RO", { style: "currency", currency: "RON" });
}

function todayISO() {
  const d = new Date();
  const tzOff = d.getTimezoneOffset() * 60000;
  return new Date(d - tzOff).toISOString().slice(0, 10);
}

let state = loadState();

// Elements
const txForm = document.getElementById("txForm");
const catForm = document.getElementById("catForm");

const dateEl = document.getElementById("date");
const typeEl = document.getElementById("type");
const categoryEl = document.getElementById("category");
const amountEl = document.getElementById("amount");
const noteEl = document.getElementById("note");

const monthFilterEl = document.getElementById("monthFilter");
const categoryFilterEl = document.getElementById("categoryFilter");
const clearFiltersBtn = document.getElementById("clearFilters");

const txList = document.getElementById("txList");
const catList = document.getElementById("catList");
const catReport = document.getElementById("catReport");

const sumIncomeEl = document.getElementById("sumIncome");
const sumExpenseEl = document.getElementById("sumExpense");
const sumBalanceEl = document.getElementById("sumBalance");

const exportBtn = document.getElementById("exportBtn");
const importFile = document.getElementById("importFile");
const wipeBtn = document.getElementById("wipeBtn");

// Init defaults
dateEl.value = todayISO();
monthFilterEl.value = todayISO().slice(0, 7);

function uid() {
  return Math.random().toString(16).slice(2) + Date.now().toString(16);
}

function renderCategorySelects() {
  categoryEl.innerHTML = "";
  categoryFilterEl.innerHTML = `<option value="">Toate</option>`;

  state.categories.forEach(c => {
    const opt1 = document.createElement("option");
    opt1.value = c;
    opt1.textContent = c;
    categoryEl.appendChild(opt1);

    const opt2 = document.createElement("option");
    opt2.value = c;
    opt2.textContent = c;
    categoryFilterEl.appendChild(opt2);
  });
}

function getTransactionsForMonth(monthYYYYMM) {
  return state.transactions.filter(t => (monthYYYYMM ? t.date.startsWith(monthYYYYMM) : true));
}

function getFilteredTransactions() {
  const m = monthFilterEl.value; // YYYY-MM
  const cat = categoryFilterEl.value;

  return state.transactions
    .filter(t => (m ? t.date.startsWith(m) : true))
    .filter(t => (cat ? t.category === cat : true))
    .sort((a,b) => (a.date < b.date ? 1 : -1));
}

function recalcAndRender() {
  renderCategorySelects();

  const month = monthFilterEl.value;
  const monthAll = getTransactionsForMonth(month);
  const list = getFilteredTransactions();

  // Month totals (ignores category filter so it's a true monthly report)
  let incomeM = 0;
  let expenseM = 0;
  for (const t of monthAll) {
    if (t.type === "income") incomeM += Number(t.amount);
    else expenseM += Number(t.amount);
  }
  sumIncomeEl.textContent = fmtMoney(incomeM);
  sumExpenseEl.textContent = fmtMoney(expenseM);
  sumBalanceEl.textContent = fmtMoney(incomeM - expenseM);

  // Transactions list (respects filters)
  txList.innerHTML = "";
  if (list.length === 0) {
    txList.innerHTML = `<div class="muted small">Nicio tranzacție pentru filtrele selectate.</div>`;
  } else {
    for (const t of list) {
      const el = document.createElement("div");
      el.className = "item";

      const badgeClass = t.type === "income" ? "income" : "expense";
      const badgeText = t.type === "income" ? "Venit" : "Cheltuială";

      el.innerHTML = `
        <div>
          <div class="title">${escapeHtml(t.category)} — ${fmtMoney(t.amount)}</div>
          <div class="meta">
            <span class="badge ${badgeClass}">${badgeText}</span>
            <span class="badge">${t.date}</span>
            ${t.note ? `<span class="badge">${escapeHtml(t.note)}</span>` : ""}
          </div>
        </div>
        <div class="right">
          <button class="iconbtn" data-action="edit" data-id="${t.id}">Editează</button>
          <button class="iconbtn" data-action="del" data-id="${t.id}">Șterge</button>
        </div>
      `;
      txList.appendChild(el);
    }
  }

  // Category report for month (ignores category filter)
  const byCat = new Map(); // cat -> {income, expense}
  for (const t of monthAll) {
    const cur = byCat.get(t.category) || { income: 0, expense: 0 };
    if (t.type === "income") cur.income += Number(t.amount);
    else cur.expense += Number(t.amount);
    byCat.set(t.category, cur);
  }

  const rows = Array.from(byCat.entries())
    .map(([category, v]) => ({ category, ...v, balance: v.income - v.expense }))
    .sort((a,b) => Math.abs(b.balance) - Math.abs(a.balance));

  catReport.innerHTML = "";
  if (rows.length === 0) {
    catReport.innerHTML = `<div class="muted small">Nicio tranzacție în luna selectată.</div>`;
  } else {
    for (const r of rows) {
      const el = document.createElement("div");
      el.className = "item";
      const sign = r.balance >= 0 ? "+" : "";
      el.innerHTML = `
        <div>
          <div class="title">${escapeHtml(r.category)}</div>
          <div class="meta">
            <span class="badge income">Venit: ${fmtMoney(r.income)}</span>
            <span class="badge expense">Chelt: ${fmtMoney(r.expense)}</span>
            <span class="badge">Net: ${sign}${fmtMoney(r.balance)}</span>
          </div>
        </div>
        <div class="right">
          <button class="iconbtn" data-action="quick-filter" data-cat="${encodeURIComponent(r.category)}">Filtrează</button>
        </div>
      `;
      catReport.appendChild(el);
    }
  }

  // Categories list
  catList.innerHTML = "";
  state.categories.forEach(c => {
    const el = document.createElement("div");
    el.className = "item";
    el.innerHTML = `
      <div>
        <div class="title">${escapeHtml(c)}</div>
        <div class="meta"><span class="badge">Categorie</span></div>
      </div>
      <div class="right">
        <button class="iconbtn" data-action="rename-cat" data-cat="${encodeURIComponent(c)}">Redenumește</button>
        <button class="iconbtn" data-action="del-cat" data-cat="${encodeURIComponent(c)}">Șterge</button>
      </div>
    `;
    catList.appendChild(el);
  });

  saveState(state);
}

function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

// Add transaction
txForm.addEventListener("submit", (e) => {
  e.preventDefault();

  const tx = {
    id: uid(),
    date: dateEl.value,
    type: typeEl.value,
    category: categoryEl.value,
    amount: Number(amountEl.value),
    note: noteEl.value.trim()
  };

  state.transactions.push(tx);

  amountEl.value = "";
  noteEl.value = "";
  recalcAndRender();
});

// Add category
catForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const input = document.getElementById("newCategory");
  const name = input.value.trim();
  if (!name) return;

  const exists = state.categories.some(c => c.toLowerCase() === name.toLowerCase());
  if (exists) {
    alert("Categoria există deja.");
    return;
  }

  state.categories.push(name);
  state.categories.sort((a,b) => a.localeCompare(b, "ro"));
  input.value = "";
  recalcAndRender();
});

// Actions: edit/delete tx, rename/delete category
document.addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (!btn) return;
  const action = btn.dataset.action;

  if (action === "del") {
    const id = btn.dataset.id;
    if (!confirm("Ștergi tranzacția?")) return;
    state.transactions = state.transactions.filter(t => t.id !== id);
    recalcAndRender();
  }

  if (action === "edit") {
    const id = btn.dataset.id;
    const t = state.transactions.find(x => x.id === id);
    if (!t) return;

    const newDate = prompt("Data (YYYY-MM-DD):", t.date) ?? t.date;
    const newType = prompt("Tip (income/expense):", t.type) ?? t.type;
    const newCat  = prompt("Categorie:", t.category) ?? t.category;
    const newAmt  = prompt("Sumă:", String(t.amount)) ?? String(t.amount);
    const newNote = prompt("Notiță:", t.note || "") ?? (t.note || "");

    if (!/^\d{4}-\d{2}-\d{2}$/.test(newDate)) return alert("Data invalidă.");
    if (!["income","expense"].includes(newType)) return alert("Tip invalid (income/expense).");
    if (!state.categories.includes(newCat)) return alert("Categoria nu există. Creeaz-o întâi.");
    const amt = Number(newAmt);
    if (!Number.isFinite(amt) || amt < 0) return alert("Sumă invalidă.");

    t.date = newDate;
    t.type = newType;
    t.category = newCat;
    t.amount = amt;
    t.note = String(newNote || "").trim();

    recalcAndRender();
  }

  if (action === "rename-cat") {
    const cat = decodeURIComponent(btn.dataset.cat);
    const newName = (prompt("Nume nou categorie:", cat) || "").trim();
    if (!newName || newName === cat) return;

    const exists = state.categories.some(c => c.toLowerCase() === newName.toLowerCase());
    if (exists) return alert("Există deja o categorie cu acest nume.");

    state.categories = state.categories.map(c => (c === cat ? newName : c));
    state.transactions.forEach(t => { if (t.category === cat) t.category = newName; });

    state.categories.sort((a,b)=>a.localeCompare(b,"ro"));
    recalcAndRender();
  }

  if (action === "del-cat") {
    const cat = decodeURIComponent(btn.dataset.cat);
    const used = state.transactions.some(t => t.category === cat);
    if (used) return alert("Nu poți șterge categoria: există tranzacții înregistrate pe ea.");

    if (!confirm(`Ștergi categoria "${cat}"?`)) return;
    state.categories = state.categories.filter(c => c !== cat);
    recalcAndRender();
  }

  if (action === "quick-filter") {
    const cat = decodeURIComponent(btn.dataset.cat);
    categoryFilterEl.value = cat;
    recalcAndRender();
  }
});

// Filters
monthFilterEl.addEventListener("change", recalcAndRender);
categoryFilterEl.addEventListener("change", recalcAndRender);
clearFiltersBtn.addEventListener("click", () => {
  monthFilterEl.value = todayISO().slice(0, 7);
  categoryFilterEl.value = "";
  recalcAndRender();
});

// Export / Import
exportBtn.addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `buget-backup-${todayISO()}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

importFile.addEventListener("change", async () => {
  const file = importFile.files?.[0];
  if (!file) return;

  try {
    const text = await file.text();
    const data = JSON.parse(text);

    if (!data || !Array.isArray(data.categories) || !Array.isArray(data.transactions)) {
      throw new Error("Format invalid.");
    }

    state = {
      categories: [...new Set(data.categories.map(String))],
      transactions: data.transactions.map(t => ({
        id: String(t.id || uid()),
        date: String(t.date || todayISO()),
        type: t.type === "income" ? "income" : "expense",
        category: String(t.category || "General"),
        amount: Number(t.amount || 0),
        note: String(t.note || "")
      }))
    };

    for (const t of state.transactions) {
      if (!state.categories.includes(t.category)) state.categories.push(t.category);
    }

    state.categories.sort((a,b)=>a.localeCompare(b,"ro"));
    recalcAndRender();
    alert("Import reușit.");
  } catch (err) {
    alert("Nu am putut importa fișierul. Verifică formatul JSON.");
  } finally {
    importFile.value = "";
  }
});

wipeBtn.addEventListener("click", () => {
  if (!confirm("Sigur vrei să ștergi TOATE datele?")) return;
  localStorage.removeItem(LS_KEY);
  state = loadState();
  recalcAndRender();
});

// Initial render
recalcAndRender();

// PWA install prompt
let deferredPrompt = null;
const installBtn = document.getElementById("installBtn");

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  installBtn.hidden = false;
});

installBtn.addEventListener("click", async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  installBtn.hidden = true;
});
