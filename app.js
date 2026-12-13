(() => {
  'use strict';
  const tabs = [
    ['dashboard', '', 'Hoje'],
    ['agenda', '', 'Agenda'],
    ['todo', '', 'Tarefas'],
    ['finance', '', 'Finanças'],
    ['agency', '', 'Negócios'],
    ['music', '', 'CNLS'],
    ['goals', '', 'Metas'],
    ['appearance', '', 'Personalização'],
  ];
  let sidebarCollapsed = false;
  try {
    sidebarCollapsed = localStorage.getItem('lifeos-sidebar-collapsed') === 'true';
  } catch {}
  let animatePage = true;
  let page = 'dashboard',
    filter = '',
    modal = null,
    clientId = null,
    agencyView = 'overview';
  const blank = () => ({
    leads: [],
    projects: [],
    transactions: [],
    goals: [],
    events: [],
    tasks: [],
    clients: [],
    clientTasks: [],
    clientFiles: [],
    ideas: [],
    followups: [],
    appearance: {},
    bankBalance: 0,
  });
  let db = blank();
  const root = document.getElementById('root');
  const esc = (s) =>
    String(s ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  const euro = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }),
    dayFormat = new Intl.DateTimeFormat('pt-PT');
  const money = (n) => euro.format(Number(n) || 0);
  const date = (s) =>
    s && !isNaN(Date.parse(s + 'T12:00:00')) ? dayFormat.format(new Date(s + 'T12:00:00')) : '—';
  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const save = () => {
    if (!window.lifeosSync?.ready) {
      alert('A sincronização ainda não está pronta.');
      return;
    }
    window.lifeosSync.save(db);
  };
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));
  const sum = (a, fn) => a.reduce((x, y) => x + fn(y), 0);
  const income = () =>
    sum(
      db.transactions.filter((x) => x.type === 'Receita'),
      (x) => +x.amount,
    );
  const expenses = () =>
    sum(
      db.transactions.filter((x) => x.type === 'Despesa'),
      (x) => +x.amount,
    );
  const currentMonth = () => today().slice(0, 7);
  const monthTx = () => {
    const month = currentMonth();
    return db.transactions.filter((x) => (x.date || '').slice(0, 7) === month);
  };
  const mIncome = () =>
    sum(
      monthTx().filter((x) => x.type === 'Receita'),
      (x) => +x.amount,
    );
  const mExpense = () =>
    sum(
      monthTx().filter((x) => x.type === 'Despesa'),
      (x) => +x.amount,
    );
  const badge = (s) =>
    `<span class="pill ${/ganho|conclu|pago|feito|ativo|entregue/i.test(s) ? 'good' : /perdido|atrasad|cancel/i.test(s) ? 'bad' : 'warn'}">${esc(s)}</span>`;
  const empty = (s) => `<div class="empty">${esc(s)}</div>`;
  const btn = (text, action = 'add') =>
    `<button class="btn primary" data-action="${action}">${text}</button>`;
  const section = (title, body, extra = '') =>
    `<section class="section"><div class="section-header"><h2>${title}</h2>${extra}</div>${body}</section>`;
  const stat = (label, value, hint) =>
    `<div class="card"><div class="muted">${label}${page === 'dashboard' ? icon({ 'Saldo do mês': 'finance', 'Tarefas abertas': 'todo', 'Leads ativos': 'agency', 'Projetos musicais': 'music' }[label]) : ''}</div><div class="number">${value}</div><div class="hint">${hint}</div></div>`;
  const table = (headers, rows) =>
    rows.length
      ? `<div class="tablewrap"><table><thead><tr>${headers.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows
          .map((row) => {
            let i = 0;
            return row.replace(/<td(?=[ >])/g, () => '<td data-label="' + esc(headers[i++]) + '"');
          })
          .join('')}</tbody></table></div>`
      : empty('Ainda não existem registos. Adiciona o primeiro.');
  const del = (type, id) =>
    `<button class="btn small danger" data-delete="${type}" data-id="${esc(id)}" title="Eliminar">Eliminar</button>`;
  const edit = (type, id) =>
    `<button class="btn small" data-edit="${type}" data-id="${esc(id)}">Editar</button>`;
  const actionButtons = (type, x) => `<div class="actions">${edit(type, x.id)}${del(type, x.id)}</div>`;
  // LifeOS — datas de calendário locais, sem conversão para UTC.
  const isoDay = (d) =>
    [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join(
      '-',
    );
  function shiftDay(day, n) {
    const d = new Date(day + 'T12:00:00');
    d.setDate(d.getDate() + n);
    return isoDay(d);
  }
  function weekStart(day) {
    return shiftDay(day, -((new Date(day + 'T12:00:00').getDay() + 6) % 7));
  }
  const shortDay = (day, options = { day: 'numeric', month: 'short' }) =>
    new Date(day + 'T12:00:00').toLocaleDateString('pt-PT', options);
  let focusDate = today(),
    view = 'week',
    area = '';
  const areas = [
    'Pessoal',
    'TC Acoustics',
    'Make A Vision',
    'LM Cosmetic',
    'CNLS',
    'Estudos',
    'Trabalho',
    'Agência IA',
    'Outro',
  ];
  const priority = (x) => ({ Alta: 0, Normal: 1, Baixa: 2 })[x.priority] ?? 1;
  const sortedTasks = () =>
    [...db.tasks].sort(
      (a, b) =>
        Number(a.done || false) - Number(b.done || false) ||
        priority(a) - priority(b) ||
        (a.deadline || '9999').localeCompare(b.deadline || '9999'),
    );
  function taskRow(x) {
    const sub = [x.category, x.priority, x.deadline ? date(x.deadline) : ''].filter(Boolean).join(' · ');
    return `<div class="taskline ${x.done ? 'checked' : ''}"><input type="checkbox" class="checkbox" aria-label="Concluir ${esc(x.title)}" data-task="${esc(x.id)}" ${x.done ? 'checked' : ''}><button data-edit="tasks" data-id="${esc(x.id)}">${esc(x.title)}<small class="${!x.done && (priority(x) === 0 || (x.deadline && x.deadline < today())) ? 'late' : ''}">${esc(sub)}</small></button>${page === 'agenda' || page === 'todo' ? del('tasks', x.id) : ''}</div>`;
  }

  function entries() {
    const out = [],
      owners = new Map(db.clients.map((c) => [c.id, c.name]));
    function add(type, x, day, label, group) {
      if (!day || x.done || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
      out.push({ type, x, day, label, group: group || titles[type], time: x.time || '' });
    }
    db.events.forEach((x) => add('events', x, x.date, x.title, x.category));
    db.tasks.forEach((x) => add('tasks', x, x.deadline, x.title, x.category));
    db.followups.forEach((x) => add('followups', x, x.date, x.title, x.contact));
    db.clientTasks.forEach((x) => add('clientTasks', x, x.deadline, x.title, owners.get(x.clientId)));
    db.projects
      .filter((x) => x.status !== 'Entregue')
      .forEach((x) => add('projects', x, x.deadline, x.title + ' · ' + x.artist, 'CNLS'));
    db.leads
      .filter((x) => !['Ganho', 'Perdido'].includes(x.status))
      .forEach((x) => add('leads', x, x.nextDate, x.name, 'Make A Vision'));
    db.goals
      .filter((x) => !(x.target > 0 && x.current >= x.target))
      .forEach((x) => add('goals', x, x.deadline, x.title, x.area));
    return out.sort(
      (a, b) =>
        a.day.localeCompare(b.day) ||
        (a.time || '99').localeCompare(b.time || '99') ||
        priority(a.x) - priority(b.x),
    );
  }
  function dateStrip(rows) {
    const start = weekStart(focusDate);
    return `<div class="dates">${Array.from({ length: 7 }, (_, i) => {
      const day = shiftDay(start, i),
        count = rows.filter((y) => y.day === day).length;
      return `<button data-focusday="${day}" data-drop="${day}" aria-pressed="${day === focusDate}" title="${date(day)} · ${count} registos"><small>${['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'][i]}</small><b>${+day.slice(-2)}</b><em>${'•'.repeat(Math.min(3, count))}</em></button>`;
    }).join('')}</div>`;
  }
  function line(y, past = false) {
    const { x, type, day, label, group, time } = y;
    return `<div class="slot"><button data-edit="${type}" data-id="${esc(x.id)}" ${type === 'events' ? 'draggable="true"' : ''}><span class="${past ? 'late' : ''}">${past ? shortDay(day) : esc(time) || 'Dia todo'}</span><div>${esc(label)}<small>${esc(titles[type] + ' · ' + group)}</small></div></button>${type === 'events' && page === 'agenda' ? del(type, x.id) : type === 'followups' ? `<button class="btn small" data-action="complete-followup" data-id="${esc(x.id)}">Concluir</button>` : ''}</div>`;
  }
  const dayItems = (rows, d) =>
    rows
      .filter((y) => y.day === d)
      .map((y) => line(y))
      .join('') || empty('Sem compromissos ou prazos neste dia.');
  const dayName = (day) =>
    day === today() ? 'Hoje' : shortDay(day, { weekday: 'long', day: 'numeric', month: 'short' });
  const addOn = (d) =>
    `<button class="btn small" data-action="day-add" data-date="${d}">+ Compromisso</button>`;
  function timeline(rows, d) {
    return section(dayName(d), dayItems(rows, d), addOn(d));
  }
  function trend() {
    const buckets = new Map();
    for (const x of db.transactions) {
      const key = x.date?.slice(0, 7);
      if (!buckets.has(key)) buckets.set(key, { a: 0, b: 0 });
      const amount = Number(x.amount) || 0;
      if (x.type === 'Receita') buckets.get(key).a += amount;
      if (x.type === 'Despesa') buckets.get(key).b += amount;
    }
    const totals = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(today() + 'T12:00:00');
      d.setDate(1);
      d.setMonth(d.getMonth() - 5 + i);
      const m = isoDay(d).slice(0, 7);
      return { month: shortDay(isoDay(d), { month: 'short' }), ...(buckets.get(m) || { a: 0, b: 0 }) };
    });
    const max = Math.max(1, ...totals.flatMap((v) => [v.a, v.b]));
    return section(
      'Últimos seis meses',
      `<div class="legend"><span>● Receitas</span><span>● Despesas</span></div><div class="bars">${totals.map((v) => `<button data-monthinfo="${esc(v.month + ' · ' + money(v.a) + ' de receitas · ' + money(v.b) + ' de despesas')}" aria-label="${v.month} receitas ${money(v.a)}, despesas ${money(v.b)}"><i style="height:${(100 * v.a) / max}px"></i><i style="height:${(100 * v.b) / max}px"></i><small>${v.month}</small></button>`).join('')}</div><small id="monthInfo" aria-live="polite">Seleciona um mês para ver os valores.</small>`,
      page === 'finance' ? '' : `<button class="btn small" data-page="finance">Finanças →</button>`,
    );
  }
  function dashboard() {
    const nowDay = today(),
      rows = entries(),
      past = rows.filter((y) => y.day < nowDay && y.type !== 'events');
    const tasks = sortedTasks().filter((x) => !x.done),
      done = db.tasks.length - tasks.length;
    const next = rows.find(
      (y) =>
        y.day >= nowDay &&
        y.type === 'events' &&
        (y.day > nowDay || !y.time || y.time >= new Date().toTimeString().slice(0, 5)),
    );
    return `<div class="overview" data-upcoming="${esc(next?.x.id)}"><div><small>PRÓXIMO COMPROMISSO</small><h2>${next ? esc(next.label) : 'Agenda livre'}</h2><span>${next ? esc([dayName(next.day), next.time, next.group].filter(Boolean).join(' · ')) : 'Adiciona o teu próximo compromisso.'}</span><button class="hero-go" data-next="${next?.day || today()}" data-page="agenda">Abrir agenda ${icon('arrow')}</button></div></div>
  <div class="cards">${stat('Saldo do mês', money(mIncome() - mExpense()), money(mIncome()) + ' de receitas')}${stat('Tarefas abertas', tasks.length, done + ' concluídas')}${stat('Leads ativos', db.leads.filter((x) => !['Ganho', 'Perdido'].includes(x.status)).length, 'Pipeline comercial')}${stat('Projetos musicais', db.projects.filter((x) => x.status !== 'Entregue').length, 'Por entregar')}</div>
  <div class="grid2"><div>${section('A minha semana', dateStrip(rows) + `<div class="planhead">${dayName(focusDate)} ${addOn(focusDate)}</div>` + dayItems(rows, focusDate), weekControls())}
  ${past.length ? section('Em atraso · ' + past.length, past.map((y) => line(y, true)).join('')) : ''}
  ${trend()}${ideasPanel()}</div><div>
  ${section('Prioridades', tasks.slice(0, 6).map(taskRow).join('') || empty('Tudo em dia.') + '', btn('+ Tarefa', 'add-task'))}
  ${followupPanel()}${section('Metas', db.goals.length ? db.goals.map((x) => `<button class="goalbar" data-edit="goals" data-id="${esc(x.id)}">${esc(x.title)} · ${esc(x.current)} / ${esc(x.target)} ${esc(x.unit)}<progress max="${Number(x.target) || 1}" value="${Number(x.current) || 0}"></progress></button>`).join('') : empty('Define a tua primeira meta.'), '<button class="btn small" data-page="goals">Ver metas</button>')}</div></div>`;
  }
  function weekControls() {
    return `<div class="switch"><button data-step="-1" aria-label="Anterior">‹</button><button data-step="0">Hoje</button><button data-step="1" aria-label="Seguinte">›</button></div>`;
  }
  function monthGrid(rows) {
    const month = focusDate.slice(0, 7),
      first = month + '-01',
      start = weekStart(first);
    const cells = Array.from({ length: 42 }, (_, i) => {
      const d = shiftDay(start, i),
        list = rows.filter((y) => y.day === d);
      if (i >= 35 && d.slice(0, 7) > month && shiftDay(start, 35).slice(0, 7) > month) return '';
      return `<div class="cal-day ${d === focusDate ? 'selected' : ''} ${d.slice(0, 7) !== month ? 'dim' : ''}" data-drop="${d}"><button data-focusday="${d}" class="cal-number">${+d.slice(-2)}${list.length ? ' · ' + list.length : ''}</button>${list
        .slice(0, 3)
        .map(
          (y) =>
            `<button class="cal-event" data-id="${esc(y.x.id)}" data-edit="${y.type}" draggable="${y.type === 'events'}">${esc(y.label)}</button>`,
        )
        .join('')}</div>`;
    }).join('');
    return (
      '<div class="cal-grid">' +
      ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']
        .map((n) => '<div class="cal-weekday">' + n + '</div>')
        .join('') +
      cells +
      '</div>'
    );
  }
  function agenda() {
    const all = entries(),
      groups = [...new Set([...areas, ...all.map((x) => x.group)])];
    const rows = all.filter((y) => !area || y.group === area);
    const tasks = sortedTasks().filter((x) => !area || x.category === area);
    const head = `<div class="planhead"><div class="switch">${[
      ['day', 'Dia'],
      ['week', 'Semana'],
      ['month', 'Mês'],
    ]
      .map(([key, title]) => `<button data-view="${key}" aria-pressed="${view === key}">${title}</button>`)
      .join(
        '',
      )}</div><select class="field" id="area" aria-label="Área ou contacto"><option value="">Todas as áreas</option>${groups.map((g) => `<option ${area === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select><input id="jump" class="field" aria-label="Ir para data" type="date" value="${focusDate}"></div>`;
    const start = weekStart(focusDate);
    const body =
      view !== 'week'
        ? timeline(rows, focusDate)
        : Array.from({ length: 7 }, (_, i) => shiftDay(start, i))
            .filter((d) => d === focusDate || rows.some((y) => y.day === d))
            .map((d) => timeline(rows, d))
            .join('');
    return (
      section(
        shortDay(focusDate, { month: 'long', year: 'numeric' }),
        head +
          (view === 'month' ? monthGrid(rows) : dateStrip(rows)) +
          '<small>Abre um compromisso para o editar ou arrasta-o para outro dia.</small>',
        weekControls(),
      ) +
      body +
      section(
        'Tarefas',
        tasks
          .filter((x) => !x.done)
          .map(taskRow)
          .join('') || empty('Sem tarefas pendentes.'),
        btn('+ Tarefa', 'add-task'),
      ) +
      `<details class="section"><summary>Concluídas · ${tasks.filter((x) => x.done).length}</summary>${tasks
        .filter((x) => x.done)
        .map(taskRow)
        .join('')}</details>`
    );
  }

  function agency() {
    if (clientId) return clientDetail();
    if (agencyView === 'clients') return clientsPage();
    let a = db.leads.filter(
      (x) =>
        (!listState.stage || x.status === listState.stage) &&
        matches([x.name, x.contact, x.service, x.status, x.notes], filter),
    );
    return `<div class="cards">${stat('Clientes totais', db.clients.length, 'Negócios registados')}${stat('Clientes ativos', db.clients.filter((x) => x.status === 'Ativo').length, 'Em gestão')}${stat(
      'Mensalidades previstas',
      money(
        sum(
          db.clients.filter((x) => x.status === 'Ativo'),
          (x) => +x.monthly,
        ),
      ),
      'Valores configurados',
    )}${stat('Tarefas por concluir', db.clientTasks.filter((x) => !x.done).length, 'Todos os clientes')}</div>${section('Gestão de negócios', `<div class="business-entry"><div><div class="eyebrow">ÁREA DE CLIENTES</div><h3>Negócios que estou a gerir</h3><p class="muted">Consulta a lista dos teus negócios e entra no mini dashboard individual de cada empresa.</p></div><button class="btn primary" data-action="open-clients">Ver negócios geridos →</button></div>`)}${section(
      'CRM · Pipeline comercial',
      `<div class="toolbar"><input id="search" class="field" placeholder="Pesquisar leads..." value="${esc(filter)}">${selectBox('stage', 'Todos os estados', fields.leads[4][3])}${btn('+ Novo lead')}</div>` +
        table(
          ['Negócio / Cliente', 'Serviço', 'Contacto', 'Valor', 'Estado', 'Próximo contacto', ''],
          batch(a).map(
            (x) =>
              `<tr><td><strong>${esc(x.name)}</strong><div class="muted mini">${esc(x.notes || '')}</div></td><td>${esc(x.service)}</td><td>${esc(x.contact)}</td><td>${money(x.value)}</td><td>${badge(x.status)}</td><td>${date(x.nextDate)}</td><td>${actionButtons('leads', x)}</td></tr>`,
          ),
        ) +
        pager(a),
    )}`;
  }
  function clientsPage() {
    return `<div class="toolbar"><button class="btn" data-action="back-agency">← Agência IA</button>${btn('+ Novo negócio', 'add-client')}</div><div class="client-hero"><div><div class="eyebrow">AGÊNCIA IA / CLIENTES</div><h2>Negócios geridos</h2><p class="muted">Seleciona uma empresa para abrir o respetivo mini dashboard.</p></div><strong>${db.clients.length} ${db.clients.length === 1 ? 'negócio' : 'negócios'}</strong></div>${db.clients.length ? `<div class="client-grid">${db.clients.map((x) => `<div class="client-card"><div class="muted mini">${esc(x.service || 'Serviço')}</div><h3>${esc(x.name)}</h3><div>${badge(x.status || 'Ativo')}</div><div class="actions"><button class="btn primary small" data-client="${esc(x.id)}">Abrir dashboard →</button>${edit('clients', x.id)}${del('clients', x.id)}</div></div>`).join('')}</div>` : empty('Ainda não existem negócios. Clica em «Novo negócio» para adicionares o primeiro.')}`;
  }

  let accountEpoch = 0;
  let lmAgentData = { settings: null, leads: [], runs: [], loading: false, error: '' };
  async function lmAgentLoad() {
    const epoch = accountEpoch;
    const api = window.lifeosSync?.client;
    if (!api) return;
    lmAgentData.loading = true;
    try {
      const [a, b, c] = await Promise.all([
        api.from('lm_agent_settings').select('*').maybeSingle(),
        api.from('lm_agent_leads').select('*').order('created_at', { ascending: false }).limit(500),
        api.from('lm_agent_runs').select('*').order('started_at', { ascending: false }).limit(20),
      ]);
      if (epoch !== accountEpoch) return;
      for (const x of [a, b, c]) if (x.error) throw x.error;
      lmAgentData = { settings: a.data, leads: b.data || [], runs: c.data || [], loading: false, error: '' };
    } catch (e) {
      if (epoch !== accountEpoch) return;
      lmAgentData.loading = false;
      lmAgentData.error = e.message;
    }
    if (page === 'agency' && clientId && !root.querySelector('.modal-back')) render();
  }
  function lmAgentPanel() {
    const a = lmAgentData,
      s = a.settings || {},
      leads = a.leads || [];
    return section(
      'LM Agent · Prospecção B2B',
      `<p class="muted">Base de prospeção separada do CRM Netlify. O agente ainda não pesquisa nem envia mensagens automaticamente.</p><div class="cards">${stat('Registos do agente', leads.length, 'Supabase')}${stat('Por contactar', leads.filter((x) => x.status === 'novo' || x.status === 'qualificado').length, 'Ainda sem abordagem')}${stat('Mensagens preparadas', leads.filter((x) => x.status === 'mensagem_preparada').length, 'Aguardam aprovação')}${stat('Execuções', a.runs.length, 'Histórico recente')}</div><div class="toolbar"><button class="btn" data-action="lm-refresh">Atualizar</button><button class="btn primary" data-action="lm-import">Importar backup do CRM</button><input type="file" id="lm-backup-input" accept=".json,application/json" style="display:none"><span class="muted mini">Execução automática: ${s.enabled ? 'configurada' : 'desativada'} · Envio automático: desativado</span></div>${a.error ? '<p class="notice">' + esc(a.error) + '</p>' : ''}${
        leads.length
          ? table(
              ['Negócio', 'Cidade', 'Estado', 'Mensagem'],
              leads
                .slice(0, 30)
                .map(
                  (x) =>
                    `<tr><td>${esc(x.name)}</td><td>${esc(x.city)}</td><td>${badge(x.status)}</td><td>${esc(x.draft_message || '—')}</td></tr>`,
                ),
            )
          : empty('Importa um backup JSON do CRM para iniciar a ligação, sem apagar os dados existentes.')
      }`,
    );
  }
  async function lmImportBackup(file) {
    if (!file) return;
    try {
      const raw = JSON.parse(await file.text());
      if (!Array.isArray(raw.leads)) throw Error('O backup não contém uma lista de leads válida.');
      const api = window.lifeosSync?.client;
      const u = (await api.auth.getUser()).data.user;
      if (!u) throw Error('Sessão expirada.');
      const existing = (await api.from('lm_agent_leads').select('name,city').eq('user_id', u.id)).data || [];
      const seen = new Set(existing.map((x) => (x.name + '|' + (x.city || '')).trim().toLowerCase()));
      const items = [];
      for (const x of raw.leads) {
        if (
          String(x.status || '')
            .trim()
            .toLowerCase() !== 'por contactar' ||
          !x.name
        )
          continue;
        const key = (x.name + '|' + (x.city || '')).trim().toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        items.push({
          user_id: u.id,
          name: x.name,
          city: x.city || null,
          segment: x.segment || null,
          status: 'novo',
          notes:
            'Importado do CRM Netlify; canal: ' +
            (x.channel || 'Por definir') +
            '; próximo passo: ' +
            (x.next || 'Primeira abordagem'),
        });
      }
      if (!items.length) {
        alert('Nenhum negócio novo por contactar encontrado.');
        return;
      }
      if (
        !confirm(
          'Importar ' +
            items.length +
            ' negócios Por contactar para o LM Agent? Os registos atuais não serão eliminados.',
        )
      )
        return;
      const { error } = await api.from('lm_agent_leads').insert(items);
      if (error) throw error;
      await lmAgentLoad();
      alert(items.length + ' negócios importados com sucesso.');
    } catch (e) {
      alert('Erro ao importar: ' + e.message);
    }
  }
  function clientDetail() {
    const x = db.clients.find((c) => c.id === clientId);
    if (!x) {
      clientId = null;
      return agency();
    }
    const tasks = db.clientTasks.filter((t) => t.clientId === clientId);
    const files = db.clientFiles.filter((f) => f.clientId === clientId);
    const taskList = (period) => {
      const a = tasks.filter((t) => t.period === period);
      return a.length
        ? a
            .map(
              (t) =>
                `<div class="goal-top"><label><input type="checkbox" class="checkbox" data-client-task="${esc(t.id)}" ${t.done ? 'checked' : ''}> <span style="${t.done ? 'text-decoration:line-through;opacity:.55' : ''}">${esc(t.title)}</span><span class="muted mini"> · ${date(t.deadline)}</span></label><div class="actions">${edit('clientTasks', t.id)}${del('clientTasks', t.id)}</div></div>`,
            )
            .join('')
        : empty('Sem tarefas nesta secção.');
    };
    return `<button class="btn" data-action="back-clients">← Todos os negócios</button><div class="client-hero"><div><div class="eyebrow">ESPAÇO DO CLIENTE</div><h2>${esc(x.name)}</h2><p class="muted">${esc(x.service || 'Serviços não definidos')} · ${esc(x.contact || 'Sem contacto')}</p></div><div>${badge(x.status || 'Ativo')} <strong>${money(x.monthly)}/mês</strong> ${edit('clients', x.id)}</div></div>${x.id === '3057eb79-7d1d-495a-89a2-897868918dc7' ? lmAgentPanel() : ''}<div class="cards">${stat('Tarefas pendentes', tasks.filter((t) => !t.done).length, 'Por realizar')}${stat('Esta semana', tasks.filter((t) => t.period === 'Semana' && !t.done).length, 'Por concluir')}${stat('Este mês', tasks.filter((t) => t.period === 'Mês' && !t.done).length, 'Por concluir')}${stat('Documentos', files.length, 'Links guardados')}</div><div class="grid2"><div>${section('Plano semanal', `<div class="toolbar"><button class="btn primary small" data-action="add-week-task">+ Tarefa semanal</button></div>` + taskList('Semana'))}${section('Plano mensal', `<div class="toolbar"><button class="btn primary small" data-action="add-month-task">+ Tarefa mensal</button></div>` + taskList('Mês'))}</div><div>${section('Ficheiros e recursos', `<div class="toolbar">${btn('+ Adicionar link', 'add-client-file')}</div>` + (files.length ? files.map((f) => `<div class="goal-top"><div><strong>${esc(f.title)}</strong><div class="muted mini">${esc(f.kind || 'Documento')}</div></div><div class="actions"><a class="btn small" href="${esc(/^https?:\/\//i.test(f.url) ? f.url : '#')}" target="_blank" rel="noopener noreferrer">Abrir ↗</a>${edit('clientFiles', f.id)}${del('clientFiles', f.id)}</div></div>`).join('') : empty('Adiciona links do CRM, Notion, Google Sheets, Drive e propostas.')))}${section('Notas e objetivos', `<p class="muted" style="white-space:pre-wrap">${esc(x.notes || 'Adiciona notas na edição do negócio.')}</p>`)}</div></div>`;
  }
  function music() {
    const a = db.projects
      .filter(
        (x) =>
          (!listState.stage || x.status === listState.stage) && matches([x.title, x.artist, x.notes], filter),
      )
      .sort((x, y) => (x.deadline || '9999').localeCompare(y.deadline || '9999'));
    return `<div class="cards">${stat('Projetos', db.projects.length, 'Total')}${stat('Em produção', db.projects.filter((x) => x.status === 'Em produção').length, 'A decorrer')}${stat('Por entregar', db.projects.filter((x) => x.status !== 'Entregue').length, 'Ativos')}${stat('Valor contratado', money(sum(db.projects, (x) => +x.value)), 'Não equivale a receita recebida')}</div>${section(
      'CNLS · Gestão de projetos',
      `<div class="toolbar">${searchBox('Pesquisar música')}${selectBox('stage', 'Todas as fases', fields.projects[2][3])}${btn('+ Novo projeto')}</div>` +
        table(
          ['Artista', 'Projeto / Música', 'Fase', 'Entrega', 'Valor', 'Notas', ''],
          batch(a).map(
            (x) =>
              `<tr><td><strong>${esc(x.artist)}</strong></td><td>${esc(x.title)}</td><td>${badge(x.status)}</td><td>${date(x.deadline)}</td><td>${money(x.value)}</td><td>${esc(x.notes)}</td><td>${actionButtons('projects', x)}</td></tr>`,
          ),
        ) +
        pager(a),
    )}`;
  }
  function goals() {
    return `<div class="cards">${stat('Metas', db.goals.length, 'Definidas')}${stat('Concluídas', db.goals.filter((x) => +x.current >= +x.target && +x.target > 0).length, 'Objetivos atingidos')}${stat('Em progresso', db.goals.filter((x) => +x.current < +x.target).length, 'Por concluir')}${stat('Taxa de conclusão', db.goals.length ? Math.round((100 * db.goals.filter((x) => +x.current >= +x.target && +x.target > 0).length) / db.goals.length) + '%' : '0%', 'Metas atingidas')}</div>${section('Os meus objetivos', `<div class="toolbar">${btn('+ Nova meta')}</div>` + (db.goals.length ? db.goals.map((x) => `<div class="goal"><div class="goal-top"><div><strong>${esc(x.title)}</strong><div class="muted mini">${esc(x.area)} · ${date(x.deadline)}</div></div><div class="actions"><span class="mini muted">${esc(x.current)} / ${esc(x.target)} ${esc(x.unit)}</span>${edit('goals', x.id)}${del('goals', x.id)}</div></div><div class="bar"><span style="width:${Math.min(100, Math.max(0, (100 * +x.current) / (+x.target || 1)))}%"></span></div></div>`).join('') : empty('Cria uma meta e acompanha o progresso.')))}`;
  }
  function appearance() {
    const a = db.appearance || {};
    return section(
      'Personalização da LifeOS',
      '<div class="form-grid"><div><label>Cor principal</label><input class="field" type="color" data-appearance="accent" value="' +
        esc(a.accent || '#8b9cff') +
        '"></div><div><label>Cor de fundo</label><input class="field" type="color" data-appearance="bg" value="' +
        esc(a.bg || '#080c16') +
        '"></div><div><label>Arredondamento dos cartões</label><select class="field" data-appearance="radius"><option value="15px" ' +
        ((a.radius || '15px') === '15px' ? 'selected' : '') +
        '>Suave</option><option value="4px" ' +
        (a.radius === '4px' ? 'selected' : '') +
        '>Quadrado</option><option value="25px" ' +
        (a.radius === '25px' ? 'selected' : '') +
        '>Arredondado</option></select></div><div><label>Fotografia de fundo</label><input class="field" type="file" id="background-image" accept="image/*"></div></div><p class="muted mini">Podes selecionar imagens até 20 MB. A aplicação reduz automaticamente o tamanho para sincronização entre dispositivos.</p><button class="btn" data-action="reset-appearance">Repor aparência</button>',
    );
  }
  function applyAppearance() {
    const a = db.appearance || {},
      r = document.documentElement.style;
    const tone = /^#[0-9a-f]{6}$/i.test(a.accent) ? a.accent : '#8b9cff';
    const [red, green, blue] = tone
      .slice(1)
      .match(/../g)
      .map((c) => parseInt(c, 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    r.setProperty('--ink', 0.2126 * red + 0.7152 * green + 0.0722 * blue > 0.193 ? '#080c16' : 'white');
    r.setProperty('--accent', tone);
    r.setProperty('--bg', a.bg || '#080c16');
    r.setProperty('--card-radius', a.radius || '15px');
    document.body.style.backgroundImage = a.image
      ? 'linear-gradient(#080c16bb,#080c16bb),url(' + JSON.stringify(a.image) + ')'
      : 'none';
    document.body.style.backgroundSize = 'cover';
    document.body.style.backgroundAttachment = 'fixed';
  }

  const fields = {
    ideas: [
      ['title', 'Ideia', 'text', true],
      ['notes', 'Notas', 'textarea'],
    ],
    followups: [
      ['title', 'O que fazer', 'text', true],
      ['contact', 'Cliente / artista', 'text', true],
      ['date', 'Data do acompanhamento', 'date', true],
      ['notes', 'Notas', 'textarea'],
      ['done', 'Concluído', 'select', ['Não', 'Sim']],
    ],
    clients: [
      ['name', 'Nome do negócio', 'text', true],
      ['service', 'Serviços prestados', 'text'],
      ['contact', 'Contacto', 'text'],
      ['monthly', 'Mensalidade (€)', 'number'],
      ['status', 'Estado', 'select', ['Ativo', 'Em preparação', 'Pausado', 'Terminado']],
      ['notes', 'Notas e objetivos', 'textarea'],
    ],
    clientTasks: [
      ['title', 'Tarefa', 'text', true],
      ['period', 'Período', 'select', ['Semana', 'Mês']],
      ['deadline', 'Prazo', 'date'],
      ['done', 'Concluída', 'select', ['Não', 'Sim']],
    ],
    clientFiles: [
      ['title', 'Nome do ficheiro / recurso', 'text', true],
      [
        'kind',
        'Tipo',
        'select',
        ['CRM', 'Proposta', 'Contrato', 'Relatório', 'Landing page', 'Catálogo', 'Outro'],
      ],
      ['url', 'Link HTTPS', 'url', true],
    ],
    leads: [
      ['name', 'Negócio / cliente', 'text', true],
      [
        'service',
        'Serviço',
        'select',
        ['Website', 'SEO', 'Automação IA', 'Google Business', 'Redes sociais', 'Outro'],
      ],
      ['contact', 'Contacto / Instagram', 'text'],
      ['value', 'Valor estimado (€)', 'number'],
      [
        'status',
        'Estado',
        'select',
        ['Novo', 'Contactado', 'Reunião', 'Proposta', 'Negociação', 'Ganho', 'Perdido'],
      ],
      ['nextDate', 'Próximo contacto', 'date'],
      ['notes', 'Notas', 'textarea'],
    ],
    projects: [
      ['artist', 'Artista', 'text', true],
      ['title', 'Música / projeto', 'text', true],
      [
        'status',
        'Fase',
        'select',
        ['Planeado', 'Gravação', 'Em produção', 'Mistura', 'Masterização', 'Revisão', 'Entregue'],
      ],
      ['deadline', 'Prazo de entrega', 'date'],
      ['value', 'Valor acordado (€)', 'number'],
      ['notes', 'Notas', 'textarea'],
    ],
    transactions: [
      ['description', 'Descrição', 'text', true],
      ['type', 'Tipo', 'select', ['Receita', 'Despesa']],
      [
        'category',
        'Categoria',
        'select',
        [
          'TC Acoustics',
          'Make A Vision',
          'LM Cosmetic',
          'Agência IA',
          'Produção musical',
          'Trabalho',
          'Pessoal',
          'Transporte',
          'Alimentação',
          'Outros',
        ],
      ],
      ['amount', 'Valor (€)', 'number', true],
      ['date', 'Data', 'date', true],
    ],
    goals: [
      ['title', 'Objetivo', 'text', true],
      [
        'area',
        'Área',
        'select',
        [
          'Pessoal',
          'TC Acoustics',
          'Make A Vision',
          'LM Cosmetic',
          'Agência IA',
          'Música',
          'Finanças',
          'Saúde',
          'Estudos',
        ],
      ],
      ['current', 'Progresso atual', 'number'],
      ['target', 'Objetivo numérico', 'number', true],
      ['unit', 'Unidade (€, clientes, horas...)', 'text'],
      ['deadline', 'Prazo', 'date'],
    ],
    events: [
      ['title', 'Compromisso', 'text', true],
      ['category', 'Área', 'select', areas],
      ['date', 'Data', 'date', true],
      ['time', 'Hora', 'time'],
      ['notes', 'Notas', 'textarea'],
    ],
    tasks: [
      ['title', 'Tarefa', 'text', true],
      ['category', 'Área', 'select', areas],
      ['priority', 'Prioridade', 'select', ['Normal', 'Alta', 'Baixa']],
      ['deadline', 'Prazo (opcional)', 'date'],
      ['notes', 'Notas', 'textarea'],
      ['done', 'Concluída', 'select', ['Não', 'Sim']],
    ],
  };
  const titles = {
    ideas: 'Ideia',
    followups: 'Acompanhamento',
    clients: 'Negócio',
    clientTasks: 'Tarefa do cliente',
    clientFiles: 'Recurso',
    leads: 'Lead',
    projects: 'Projeto musical',
    transactions: 'Movimento',
    goals: 'Meta',
    events: 'Compromisso',
    tasks: 'Tarefa',
  };
  function renderModal() {
    if (!modal) return '';
    const { type, id } = modal;
    let obj = db[type].find((x) => x.id === id) || {};
    if (!id && modal.seed) obj = { ...modal.seed };
    if (!id && modal.expense) obj = { type: 'Despesa' };
    if (!id && type === 'clientTasks') obj.period = modal.period || 'Semana';
    return `<div class="modal-back" id="modal-back"><div class="modal" role="dialog" aria-modal="true" aria-label="${titles[type]}"><div class="modal-head"><h2>${id ? 'Editar' : 'Adicionar'} ${titles[type].toLowerCase()}</h2><button class="btn small" data-action="close">✕</button></div><form id="entry-form"><div class="form-grid">${fields[type].map(([key, label, kind, opts]) => `<div class="${kind === 'textarea' ? 'full' : ''}"><label for="f-${key}">${label}</label>${kind === 'select' ? `<select class="field" id="f-${key}" name="${key}">${(key !== 'done' && obj[key] && !opts.includes(obj[key]) ? [obj[key], ...opts] : opts).map((v) => `<option ${String(key === 'done' ? (obj[key] ? 'Sim' : 'Não') : (obj[key] ?? '')) === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>` : kind === 'textarea' ? `<textarea class="field" id="f-${key}" name="${key}">${esc(obj[key] || '')}</textarea>` : `<input class="field" id="f-${key}" name="${key}" type="${kind}" ${opts === true ? 'required' : ''} ${kind === 'number' ? 'step="any" min="0"' : ''} value="${esc(obj[key] ?? (kind === 'date' && opts === true ? today() : ''))}">`}</div>`).join('')}${type === 'events' && !id ? '<div class="full"><label for="repeat">Repetição semanal</label><select class="field" id="repeat" name="repeat"><option value="1">Só esta vez</option><option value="2">2 semanas</option><option value="4">4 semanas</option><option value="8">8 semanas</option><option value="12">12 semanas</option></select><small class="muted">Cada data fica como um compromisso independente.</small></div>' : ''}</div><div class="modal-foot"><button class="btn" type="button" data-action="close">Cancelar</button><button class="btn primary" type="submit">Guardar</button></div></form></div></div>`;
  }
  function render() {
    const p = tabs.find((x) => x[0] === page);
    applyAppearance();
    root.innerHTML = `<div class="app ${sidebarCollapsed ? 'sidebar-collapsed' : ''}"><aside class="sidebar" id="main-navigation" aria-label="Navegação principal"><div class="brand"><span class="logo"><svg width="26" height="26" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"><path d="M5 6v16h16M12 6v9h9M19 6h2"/></svg></span><span class="brand-name">LifeOS</span></div><button class="sidebar-toggle" data-action="toggle-sidebar" aria-controls="main-navigation" aria-expanded="${!sidebarCollapsed}" aria-label="${sidebarCollapsed ? 'Expandir menu' : 'Recolher menu'}" title="${sidebarCollapsed ? 'Expandir menu' : 'Recolher menu'}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16m6-12-3 4 3 4"/></svg></button>${tabs.map((x) => `<button class="nav ${page === x[0] ? 'active' : ''}" data-page="${x[0]}" aria-label="${x[2]}" title="${x[2]}" ${page === x[0] ? 'aria-current="page"' : ''}><span class="nav-icon" aria-hidden="true">${icon(x[0])}</span><span class="nav-label">${x[2]}</span></button>`).join('')}<button class="more" data-action="more">${icon('more')}Mais</button><div class="sidebar-foot">${icon('data')} <span>Espaço pessoal</span></div></aside><main class="main"><header class="top"><div><div class="eyebrow">LifeOS</div><h1>${page === 'dashboard' ? (new Date().getHours() < 6 || new Date().getHours() >= 19 ? 'Boa noite' : new Date().getHours() < 12 ? 'Bom dia' : 'Boa tarde') : p[2]}</h1><div class="muted">${new Date().toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div></div><div class="toolbar"><button class="btn timerBtn" data-action="focus">${icon('timer')}<span data-timer>Foco</span></button><button class="btn primary quick-button"  data-action="quick" aria-label="Registo rápido">+ Registo</button><button class="btn search-open" data-action="finder" aria-label="Pesquisar" title="Pesquisar (Ctrl + K)">${icon('search')} <span>Pesquisar</span> <kbd>Ctrl K</kbd></button><span id="sync-status" class="muted mini" role="status">${esc(window.lifeosSync.status())}</span><button class="btn" aria-label="Dados" data-action="settings">${icon('data')} <span>Dados</span></button><button class="btn small" data-action="logout">Sair</button></div></header><div id="content" class="${animatePage ? 'page-enter' : ''}">${{ dashboard, todo, agency, music, finance, goals, agenda, appearance }[page]()}</div></main></div>${renderModal()}`;
    tick();
    animatePage = false;
    document.title = `${p[2]} · LifeOS`;
  }

  function quick() {
    root.insertAdjacentHTML(
      'beforeend',
      `<div class="modal-back" id="quick-back"><div class="modal" role="dialog" aria-modal="true" aria-label="Registo rápido"><div class="modal-head"><h2>Registo rápido</h2><button class="btn" data-action="close-settings" aria-label="Fechar">✕</button></div><div class="quick-options"><button class="btn" data-action="day-add" data-date="${today()}">Compromisso</button><button class="btn" data-action="new-income">Receita</button><button class="btn" data-action="quick-idea">Ideia</button><button class="btn" data-action="quick-expense">Despesa</button><button class="btn" data-action="quick-task">Tarefa</button><button class="btn" data-action="add-followup">Acompanhamento</button></div></div></div>`,
    );
    document.querySelector('#quick-back button')?.focus();
  }
  function ideasPanel() {
    return section(
      'Ideias rápidas',
      db.ideas.length
        ? db.ideas
            .map(
              (x) =>
                `<div class="goal"><strong>${esc(x.title)}</strong><p class="muted" style="white-space:pre-wrap">${esc(x.notes)}</p><div class="toolbar"><button class="btn small" data-action="idea-task" data-id="${esc(x.id)}">Criar tarefa</button>${actionButtons('ideas', x)}</div></div>`,
            )
            .join('')
        : empty('Guarda uma ideia no botão + Registo.'),
    );
  }
  function followupPanel() {
    const a = db.followups.filter((x) => !x.done).sort((a, b) => a.date.localeCompare(b.date));
    const due = a.filter((x) => x.date <= today()).length;
    return section(
      `Acompanhamentos${due ? ' · ' + due + ' por tratar' : ''}`,
      `<p class="muted">Avisos dentro da aplicação. Consulta aqui os contactos de hoje e os que ficaram em atraso.</p><div class="toolbar">${btn('+ Acompanhamento', 'add-followup')}</div>` +
        (a.length
          ? a
              .map(
                (x) =>
                  `<div class="goal"><strong>${esc(x.title)}</strong><p>${esc(x.contact)} · ${date(x.date)} ${badge(x.date < today() ? 'Atrasado' : x.date === today() ? 'Hoje' : 'Agendado')}</p><p class="muted">${esc(x.notes)}</p><div class="toolbar"><button class="btn small" data-action="complete-followup" data-id="${esc(x.id)}">Concluir</button><button class="btn small" data-action="postpone-followup" data-id="${esc(x.id)}">Amanhã</button>${actionButtons('followups', x)}</div></div>`,
              )
              .join('')
          : empty('Nenhum acompanhamento pendente.')) +
        (db.followups.some((x) => x.done)
          ? `<details><summary>Concluídos</summary>${db.followups
              .filter((x) => x.done)
              .map(
                (x) =>
                  `<div class="goal">${esc(x.title)} · ${esc(x.contact)}${actionButtons('followups', x)}</div>`,
              )
              .join('')}</details>`
          : ''),
    );
  }
  function backupPanel() {
    const copies = window.lifeosSync.backups();
    return `<h3>Sincronização</h3><p role="status">${esc(window.lifeosSync.status())}</p><button class="btn" data-action="retry-sync">Tentar sincronizar</button><button class="btn" data-action="use-remote">Carregar versão da conta</button><h3>Cópias neste dispositivo</h3><p class="muted">Até 5 cópias automáticas por conta. Não incluem a base separada do LM Agent. Exporta JSON para guardar uma cópia fora deste navegador.</p>${copies.map((x, i) => `<div class="goal-top"><span>${esc(new Date(x.at).toLocaleString('pt-PT'))}</span><button class="btn small" data-action="restore-local" data-index="${i}">Restaurar</button></div>`).join('') || empty('Ainda não há cópias locais.')}`;
  }

  function open(type, id) {
    modal = { type, id };
    render();
    setTimeout(() => document.querySelector('#entry-form input')?.focus(), 0);
  }
  function settings() {
    modal = null;
    root.insertAdjacentHTML(
      'beforeend',
      `<div class="modal-back" id="settings-back"><div class="modal"><div class="modal-head"><h2>Dados e privacidade</h2><button class="btn small" data-action="close-settings">✕</button></div><div class="notice">Os dados são sincronizados com a tua conta Supabase. Exporta cópias de segurança regularmente. Não existe ligação automática ao banco.</div><p class="muted">Podes exportar todos os registos para JSON e importá-los noutro navegador.</p><div class="toolbar"><button class="btn primary" data-action="export">Exportar dados</button><button class="btn" data-action="import">Importar JSON</button><input id="import-file" type="file" accept="application/json,.json" hidden></div>${backupPanel()}<hr style="border:0;border-top:1px solid var(--border);margin:22px 0"><button class="btn danger" data-action="reset">Apagar todos os dados</button></div></div>`,
    );
  }
  root.addEventListener('click', (e) => {
    const el = e.target.closest('[data-page],[data-client],[data-action],[data-delete],[data-edit]');
    if (!el) return;
    if (el.dataset.client) {
      clientId = el.dataset.client;
      render();
      const c = db.clients.find((x) => x.id === clientId);
      if (c && c.id === '3057eb79-7d1d-495a-89a2-897868918dc7') lmAgentLoad();
      return;
    }
    if (el.dataset.page) {
      listState.offset = 0;
      listState.stage = '';
      if (el.dataset.page === 'dashboard') focusDate = today();
      if (el.classList.contains('hero-go')) {
        focusDate = el.dataset.next || today();
        view = 'day';
      }
      area = '';
      window.scrollTo(0, 0);
      animatePage = page !== el.dataset.page;
      page = el.dataset.page;
      clientId = null;
      agencyView = 'overview';
      filter = '';
      render();
      return;
    }
    if (el.dataset.edit) {
      open(el.dataset.edit, el.dataset.id);
      return;
    }
    if (el.dataset.delete) {
      if (confirm('Eliminar este registo?')) {
        db[el.dataset.delete] = db[el.dataset.delete].filter((x) => x.id !== el.dataset.id);
        if (el.dataset.delete === 'clients') {
          db.clientTasks = db.clientTasks.filter((x) => x.clientId !== el.dataset.id);
          db.clientFiles = db.clientFiles.filter((x) => x.clientId !== el.dataset.id);
          clientId = null;
        }
        save();
        render();
      }
      return;
    }
    switch (el.dataset.action) {
      case 'toggle-sidebar': {
        sidebarCollapsed = !sidebarCollapsed;
        try {
          localStorage.setItem('lifeos-sidebar-collapsed', String(sidebarCollapsed));
        } catch {}
        root.querySelector('.app').classList.toggle('sidebar-collapsed', sidebarCollapsed);
        el.setAttribute('aria-expanded', String(!sidebarCollapsed));
        el.setAttribute('aria-label', sidebarCollapsed ? 'Expandir menu' : 'Recolher menu');
        el.title = sidebarCollapsed ? 'Expandir menu' : 'Recolher menu';
        break;
      }
      case 'idea-task': {
        const idea = db.ideas.find((x) => x.id === el.dataset.id);
        if (idea) {
          modal = { type: 'tasks', seed: { title: idea.title, notes: idea.notes } };
          render();
        }
        break;
      }
      case 'new-income':
        open('transactions');
        break;
      case 'quick':
        quick();
        break;
      case 'quick-idea':
        open('ideas');
        break;
      case 'quick-expense':
        modal = { type: 'transactions', expense: true };
        render();
        document.getElementById('f-description')?.focus();
        break;
      case 'quick-task':
        open('tasks');
        break;
      case 'add-followup':
        open('followups');
        break;
      case 'complete-followup': {
        const x = db.followups.find((x) => x.id === el.dataset.id);
        if (x) {
          x.done = true;
          save();
          render();
        }
        break;
      }
      case 'postpone-followup': {
        const x = db.followups.find((x) => x.id === el.dataset.id);
        if (x) {
          const d = new Date();
          d.setDate(d.getDate() + 1);
          x.date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          save();
          render();
        }
        break;
      }
      case 'use-remote':
        window.lifeosSync.useRemote();
        break;
      case 'retry-sync':
        window.lifeosSync.retry();
        break;
      case 'restore-local': {
        const v = window.lifeosSync.backups()[Number(el.dataset.index)];
        if (
          v &&
          confirm('Restaurar esta cópia em todos os dispositivos? Será guardada uma cópia dos dados atuais.')
        ) {
          window.lifeosSync.snapshot(db);
          db = { ...blank(), ...v.data };
          save();
          render();
        }
        break;
      }
      case 'lm-refresh':
        lmAgentLoad();
        break;
      case 'lm-import':
        document.getElementById('lm-backup-input')?.click();
        break;
      case 'add-client':
        open('clients');
        break;
      case 'add-week-task':
        modal = { type: 'clientTasks', period: 'Semana' };
        render();
        break;
      case 'add-month-task':
        modal = { type: 'clientTasks', period: 'Mês' };
        render();
        break;
      case 'add-client-file':
        open('clientFiles');
        break;
      case 'back-clients':
        clientId = null;
        agencyView = 'clients';
        render();
        break;
      case 'open-clients':
        agencyView = 'clients';
        render();
        break;
      case 'back-agency':
        agencyView = 'overview';
        render();
        break;
      case 'add':
        open(
          { agency: 'leads', music: 'projects', finance: 'transactions', goals: 'goals', agenda: 'events' }[
            page
          ],
        );
        break;
      case 'add-task':
        open('tasks');
        if (page === 'todo') {
          if (listState.group) document.getElementById('f-category').value = listState.group;
          if (listState.task === 'today') document.getElementById('f-deadline').value = today();
        }
        if (page === 'agenda') {
          if (areas.includes(area)) document.getElementById('f-category').value = area;
          document.getElementById('f-deadline').value = focusDate;
        }
        break;
      case 'day-add':
        open('events');
        if (areas.includes(area) && page === 'agenda') document.getElementById('f-category').value = area;
        document.getElementById('f-date').value = el.dataset.date;
        break;
      case 'reset-appearance':
        db.appearance = {};
        save();
        render();
        break;
      case 'close':
        modal = null;
        render();
        break;
      case 'bank-balance': {
        const value = prompt('Saldo bancário atual (€):', String(db.bankBalance ?? 0));
        if (value === null) break;
        const parsed = Number(value.trim().replace(/\s/g, '').replace(',', '.'));
        if (!Number.isFinite(parsed)) {
          alert('Introduz um valor válido.');
          break;
        }
        db.bankBalance = parsed;
        save();
        render();
        break;
      }
      case 'logout':
        Promise.resolve(window.lifeosSync.logout()).then(() => {
          if (!window.lifeosSync.ready) {
            stopClock();
            focusTitle = '';
            accountEpoch++;
            lmAgentData = { settings: null, leads: [], runs: [], loading: false, error: '' };
            page = 'dashboard';
            db = blank();
            clientId = null;
            filter = '';
            area = '';
            Object.assign(listState, {
              task: 'open',
              group: '',
              stage: '',
              period: '',
              kind: '',
              category: '',
              offset: 0,
            });
            applyAppearance();
          }
        });
        break;
      case 'settings':
        settings();
        break;
      case 'close-settings':
        render();
        break;
      case 'export': {
        const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'lifeos-backup-' + today() + '.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        break;
      }
      case 'import':
        document.getElementById('import-file').click();
        break;
      case 'reset':
        if (
          confirm(
            'Apagar TODOS os dados da tua conta em TODOS os dispositivos? Esta ação é irreversível sem backup.',
          )
        ) {
          db = blank();
          save();
          render();
        }
        break;
    }
  });
  root.addEventListener('submit', (e) => {
    if (e.target.id !== 'entry-form') return;
    e.preventDefault();
    const { type, id } = modal;
    const f = new FormData(e.target);
    const obj = { ...(id ? db[type].find((x) => x.id === id) : {}), id: id || uid() };
    for (const [key, , kind] of fields[type]) {
      let v = f.get(key) || '';
      obj[key] = kind === 'number' ? Number(v) : v;
    }
    if (type === 'tasks' || type === 'clientTasks' || type === 'followups') obj.done = obj.done === 'Sim';
    if ((type === 'clientTasks' || type === 'clientFiles') && !id) obj.clientId = clientId;
    if ((type === 'clientTasks' || type === 'clientFiles') && id)
      obj.clientId = db[type].find((x) => x.id === id)?.clientId || clientId;
    const idx = db[type].findIndex((x) => x.id === id);
    if (page === 'todo' && type === 'tasks' && !id) {
      listState.task = obj.done ? 'done' : 'open';
      listState.group = '';
      filter = '';
      listState.offset = 0;
    }
    if (idx < 0 && id) {
      alert('Registo já removido.');
      return;
    }
    if (type === 'tasks' && page === 'agenda' && area && area !== obj.category) area = '';
    if (type === 'events' && page === 'agenda') {
      focusDate = obj.date;
      area = '';
    }
    if (idx >= 0) db[type][idx] = obj;
    else db[type].push(obj);
    if (type === 'events' && !id) {
      const count = Number(f.get('repeat'));
      if ([2, 4, 8, 12].includes(count))
        for (let i = 1; i < count; i++)
          db.events.push({ ...obj, id: uid(), date: shiftDay(obj.date, i * 7) });
    }
    modal = null;
    save();
    render();
  });
  root.addEventListener('change', async (e) => {
    if (e.target.id === 'lm-backup-input') {
      await lmImportBackup(e.target.files?.[0]);
      return;
    }
    if (e.target.dataset.appearance) {
      db.appearance = db.appearance || {};
      db.appearance[e.target.dataset.appearance] = e.target.value;
      save();
      render();
      return;
    }
    if (e.target.id === 'background-image') {
      const file = e.target.files[0];
      if (file) {
        if (file.size > 20 * 1024 * 1024) {
          alert('Escolhe uma imagem com menos de 20 MB.');
          return;
        }
        try {
          const bitmap = await createImageBitmap(file);
          const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(bitmap.width * scale));
          canvas.height = Math.max(1, Math.round(bitmap.height * scale));
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#080c16';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          bitmap.close?.();
          let encoded = '';
          for (const quality of [0.82, 0.7, 0.58, 0.45]) {
            encoded = canvas.toDataURL('image/jpeg', quality);
            if (encoded.length < 750000) break;
          }
          if (encoded.length > 1100000) {
            alert('A imagem é demasiado complexa para sincronizar. Experimenta outra.');
            return;
          }
          db.appearance = db.appearance || {};
          db.appearance.image = encoded;
          save();
          render();
        } catch (err) {
          alert('Não foi possível processar a imagem: ' + err.message);
        }
      }
      return;
    }
    if (e.target.dataset.clientTask) {
      const x = db.clientTasks.find((x) => x.id === e.target.dataset.clientTask);
      if (x) {
        x.done = e.target.checked;
        save();
        render();
      }
    }
    if (e.target.dataset.task) {
      const x = db.tasks.find((x) => x.id === e.target.dataset.task);
      if (x) {
        x.done = e.target.checked;
        save();
        render();
      }
    }
    if (e.target.id === 'import-file') {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const raw = JSON.parse(await file.text());
        if (
          !raw ||
          typeof raw !== 'object' ||
          !['leads', 'projects', 'transactions', 'goals', 'events', 'tasks'].every((k) =>
            Array.isArray(raw[k]),
          )
        )
          throw Error('Formato inválido');
        for (const k of Object.keys(blank()).filter((k) => Array.isArray(blank()[k]))) {
          if (
            raw[k] !== undefined &&
            (!Array.isArray(raw[k]) ||
              raw[k].some((x) => !x || typeof x !== 'object' || Array.isArray(x) || typeof x.id !== 'string'))
          )
            throw Error('Registos inválidos: ' + k);
        }
        if (raw.followups?.some((x) => typeof x.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x.date)))
          throw Error('Data de acompanhamento inválida');
        if (
          !confirm(
            'Substituir os dados da tua conta em TODOS os dispositivos pelo ficheiro importado? Confirma que tens um backup.',
          )
        )
          return;
        window.lifeosSync.snapshot(db);
        db = {
          ...Object.fromEntries(
            Object.keys(blank())
              .filter((k) => !['bankBalance', 'appearance'].includes(k))
              .map((k) => [k, Array.isArray(raw[k]) ? raw[k] : []]),
          ),
          appearance:
            raw.appearance && typeof raw.appearance === 'object' && !Array.isArray(raw.appearance)
              ? raw.appearance
              : {},
          bankBalance: Number.isFinite(Number(raw.bankBalance)) ? Number(raw.bankBalance) : 0,
        };
        save();
        render();
      } catch (err) {
        alert('Não foi possível importar: ' + err.message);
      }
    }
  });
  root.addEventListener('input', (e) => {
    if (e.target.id === 'search') {
      listState.offset = 0;
      filter = e.target.value;
      const pos = e.target.selectionStart;
      document.getElementById('content').innerHTML = { agency, music, finance, goals, agenda, todo }[page]();
      const n = document.getElementById('search');
      n?.focus();
      n?.setSelectionRange(pos, pos);
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal) {
      modal = null;
      render();
    }
  });
  function showFinder() {
    if (!window.lifeosSync.ready || root.querySelector('.modal-back')) return;
    root.insertAdjacentHTML(
      'beforeend',
      `<div class="modal-back" id="finder"><div class="modal" role="dialog" aria-modal="true" aria-label="Pesquisa global"><div class="modal-head"><h2>Pesquisar no LifeOS</h2><button class="btn" aria-label="Fechar" data-action="close">×</button></div><input class="field" placeholder="Projeto, cliente, tarefa, valor…" aria-label="Pesquisar registos" id="query"><div id="results"></div></div></div>`,
    );
    const input = document.getElementById('query');
    const index = [],
      owners = new Map(db.clients.map((c) => [c.id, c.name]));
    for (const type of Object.keys(fields))
      for (const x of db[type]) {
        const name = x.title || x.name || x.description || titles[type];
        const sub = [
          titles[type],
          owners.get(x.clientId),
          x.artist,
          x.contact,
          x.category,
          x.date || x.deadline,
          x.amount ? money(x.amount) : '',
        ]
          .filter(Boolean)
          .join(' · ');
        index.push({
          type,
          x,
          name,
          sub,
          text: fold(sub + ' ' + fields[type].map(([key]) => x[key]).join(' ')),
        });
      }
    let limit = 40;
    const results = document.getElementById('results');
    function find() {
      const words = fold(input.value).split(/\s+/);
      const html = [];
      for (const item of index) {
        if (!words.every((w) => item.text.includes(w))) continue;
        if (html.length === limit) {
          html.push('<button id="loadMatches">Mostrar mais resultados</button>');
          break;
        }
        const { x, type, name, sub } = item;
        html.push(
          `<button data-edit="${type}" data-id="${esc(x.id)}">${esc(name)}<small>${esc(sub)}</small></button>`,
        );
      }
      results.innerHTML = html.length ? html.join('') : empty('Sem resultados. Experimenta outro termo.');
    }
    results.onclick = (e) => {
      if (e.target.id === 'loadMatches') {
        limit += 40;
        find();
      }
    };
    input.oninput = () => {
      limit = 40;
      results.scrollTop = 0;
      find();
    };
    find();
    input.focus();
    input.onkeydown = (e) => {
      if (e.key === 'Enter') document.querySelector('#results button')?.click();
    };
  }
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && window.lifeosSync.ready) {
      e.preventDefault();
      showFinder();
    }
    if (e.key === 'Escape') root.querySelector('#finder,#settings-back,#quick-back')?.remove();
  });
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.monthinfo) {
      document.getElementById('monthInfo').textContent = d.monthinfo;
      return;
    }
    if (d.action === 'finder') {
      showFinder();
      return;
    }
    if (d.view) view = d.view;
    else if (d.focusday) focusDate = d.focusday;
    else if (d.step !== undefined) {
      const n = Number(d.step),
        mode = page === 'dashboard' ? 'week' : view;
      if (!n) focusDate = today();
      else if (mode === 'month') {
        const v = new Date(focusDate + 'T12:00:00');
        v.setMonth(v.getMonth() + n, 1);
        focusDate = isoDay(v);
      } else focusDate = shiftDay(focusDate, n * (mode === 'day' ? 1 : 7));
    } else return;
    render();
  });
  root.addEventListener('change', (e) => {
    if (e.target.id === 'jump' && e.target.value) {
      focusDate = e.target.value;
      render();
    }
    if (e.target.id === 'area') {
      area = e.target.value;
      render();
    }
  });
  let dragging = null;
  root.addEventListener('dragstart', (e) => {
    const b = e.target.closest('[data-edit="events"]');
    if (!b) return;
    dragging = b.dataset.id;
    e.dataTransfer.setData('text/plain', dragging);
  });
  root.addEventListener('dragend', () => {
    dragging = null;
  });
  root.addEventListener('dragover', (e) => {
    if (dragging && e.target.closest('[data-drop]')) e.preventDefault();
  });
  root.addEventListener('drop', (e) => {
    const cell = e.target.closest('[data-drop]');
    if (!cell || !dragging) return;
    e.preventDefault();
    const x = db.events.find((item) => item.id === dragging);
    dragging = null;
    if (!x || x.date === cell.dataset.drop) return;
    focusDate = x.date = cell.dataset.drop;
    save();
    render();
  });

  // Controlos comuns e estados transitórios. Não se adicionam chaves ao documento Supabase.
  const glyphs = {
    dashboard: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
    agenda: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18m-14 5h2m4 0h3',
    todo: 'M3 6l2 2 4-5M3 16l2 2 4-5M12 6h9M12 16h9',
    agency: 'M4 7h16q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 2-2M8 7V4h8v3M2 12q10 4 20 0M12 12v4',
    music: 'M3 10v4m4-8v12m5-15v18m5-15v12m4-8v4',
    finance: 'M20 5H5a2 2 0 0 0 0 4h16v11H5q-2 0-2-2V7m18 6h-5v3h5',
    goals: 'M21 12a9 9 0 1 1-9-9M17 12a5 5 0 1 1-5-5m0 5 9-9m-4 0v4h4',
    appearance: 'M3 7h6m4 0h8M3 17h10m4 0h4M9 4h4v6H9zM13 14h4v6h-4z',
    search: 'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6',
    timer: 'M20 14a8 8 0 1 1-16 0 8 8 0 0 1 16 0M10 2h4m-2 4V3m6 5 2-2m-8 8 3-4',
    data: 'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0v12c0 4 16 4 16 0V6M4 12c0 4 16 4 16 0',
    more: 'M4 12h1m6 0h1m6 0h1',
    arrow: 'M5 12h14m-6-6 6 6-6 6',
  };
  const icon = (k) =>
    `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${glyphs[k]}"/></svg>`;
  const fold = (s) =>
    String(s ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  const matches = (list, q) => fold(list.join(' ')).includes(fold(q));
  const listState = { task: 'open', group: '', stage: '', period: '', kind: '', category: '', offset: 0 };
  function selectBox(key, title, values) {
    return `<select class="field" data-list="${key}" aria-label="${title}"><option value="">${title}</option>${values.map((v) => `<option ${listState[key] === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>`;
  }
  const searchBox = (title) =>
    `<input class="field" id="search" type="search" placeholder="${title}" aria-label="${title}" value="${esc(filter)}">`;
  const pageSize = 30;
  function batch(a) {
    const limit = Math.max(0, Math.ceil(a.length / pageSize) - 1);
    listState.offset = Math.min(limit, Math.max(0, listState.offset));
    return a.slice(listState.offset * pageSize, (listState.offset + 1) * pageSize);
  }
  function pager(a) {
    if (a.length <= pageSize) return '';
    const n = listState.offset;
    return `<div class="planhead"><button class="btn small" data-batch="-1" ${n ? '' : 'disabled'}>Anterior</button><small>${n * pageSize + 1}–${Math.min((n + 1) * pageSize, a.length)} de ${a.length}</small><button class="btn small" data-batch="1" ${(n + 1) * pageSize >= a.length ? 'disabled' : ''}>Seguinte</button></div>`;
  }
  function todo() {
    const base = sortedTasks().filter(
      (x) =>
        (!listState.group || x.category === listState.group) &&
        matches([x.title, x.notes, x.category], filter),
    );
    const day = today(),
      modes = [
        ['open', 'Abertas', (x) => !x.done],
        ['today', 'Hoje', (x) => !x.done && x.deadline === day],
        ['overdue', 'Em atraso', (x) => !x.done && x.deadline && x.deadline < day],
        ['done', 'Concluídas', (x) => x.done],
      ];
    const tasks = base.filter(modes.find((m) => m[0] === listState.task)[2]);
    return section(
      'As minhas tarefas',
      `<div class="toolbar">${searchBox('Pesquisar tarefas')}${selectBox('group', 'Todas as áreas', areas)}</div><div class="switch taskfilters">${modes.map(([id, name, fn]) => `<button data-mode="${id}" aria-pressed="${listState.task === id}">${name} · ${base.filter(fn).length}</button>`).join('')}</div>` +
        (tasks.length ? batch(tasks).map(taskRow).join('') : empty('Sem tarefas nesta seleção.')) +
        pager(tasks),
      btn('+ Tarefa', 'add-task'),
    );
  }
  let duration = 25,
    left = 1500,
    end = 0,
    clock = null,
    focusTitle = '';
  function tick() {
    if (end) left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
    const label = String(Math.floor(left / 60)).padStart(2, '0') + ':' + String(left % 60).padStart(2, '0');
    if (end && !left) {
      end = 0;
      clearInterval(clock);
      clock = null;
    }
    root
      .querySelectorAll('[data-timer]')
      .forEach(
        (n) =>
          (n.textContent =
            n.id === 'face'
              ? label
              : left === 0
                ? 'Concluído'
                : !end && left === duration * 60
                  ? 'Foco'
                  : label),
      );
    const b = root.querySelector('[data-clock="run"]');
    if (b)
      b.textContent = end
        ? 'Pausar'
        : left === 0
          ? 'Nova sessão'
          : left < duration * 60
            ? 'Continuar'
            : 'Começar';
  }
  function stopClock() {
    clearInterval(clock);
    clock = null;
    left = duration * 60;
    end = 0;
    tick();
  }
  function timerBox() {
    root.insertAdjacentHTML(
      'beforeend',
      `<div class="modal-back" id="focusBox"><div class="modal focusBox" role="dialog" aria-modal="true" aria-label="Sessão de foco"><div class="modal-head"><h2>Sessão de foco</h2><button class="btn small" data-dismiss aria-label="Fechar">×</button></div><div id="face" data-timer></div><div class="switch">${[15, 25, 50].map((n) => `<button data-minutes="${n}" aria-pressed="${n === duration}">${n} min</button>`).join('')}</div><input id="focusTitle" aria-label="Objetivo da sessão" maxlength="160" class="field" placeholder="Em que te vais concentrar?" value="${esc(focusTitle)}"><div class="toolbar"><button class="btn primary" data-clock="run">Começar</button><button class="btn" data-clock="reset">Repor</button></div><small class="muted">Podes fechar este painel. Mantém o separador aberto durante a sessão.</small></div></div>`,
    );
    tick();
    document.getElementById('focusTitle').oninput = (e) => (focusTitle = e.target.value);
    root.querySelector('[data-clock="run"]').focus();
  }
  function monthlyRows() {
    const { period, kind, category } = listState;
    return db.transactions
      .filter(
        (x) =>
          (!period || x.date?.startsWith(period)) &&
          (!category || x.category === category) &&
          (!kind || x.type === kind) &&
          matches([x.description, x.category, x.type], filter),
      )
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }
  function finance() {
    const rows = monthlyRows(),
      total = (t) =>
        sum(
          rows.filter((x) => x.type === t),
          (x) => +x.amount || 0,
        );
    const plus = total('Receita'),
      minus = total('Despesa');
    const expensesByGroup = new Map();
    for (const x of rows)
      if (x.type === 'Despesa')
        expensesByGroup.set(x.category, (expensesByGroup.get(x.category) || 0) + Number(x.amount || 0));
    const groupRows = [...expensesByGroup]
      .sort((a, b) => b[1] - a[1])
      .map(
        ([k, n]) =>
          `<div class="cost"><span>${esc(k)}</span><b>${money(n)}</b><progress value="${n}" max="${minus || 1}"></progress></div>`,
      )
      .join('');
    return (
      `<div class="toolbar controls">${searchBox('Pesquisar movimentos')}<input class="field" type="month" aria-label="Mês" data-list="period" value="${esc(listState.period)}">${selectBox('kind', 'Todos os tipos', ['Receita', 'Despesa'])}${selectBox('category', 'Categorias', fields.transactions[2][3])}<button class="btn" data-clear>Limpar filtros</button></div><div class="cards">${stat('Receitas', money(plus), 'Na seleção')}${stat('Despesas', money(minus), 'Na seleção')}${stat('Resultado', money(plus - minus), rows.length + ' movimentos')}${stat('Saldo bancário', money(db.bankBalance), '<button class="btn small" data-action="bank-balance">Atualizar saldo manual</button>')}</div><div class="grid2">${trend()}${section('Despesas por categoria', groupRows || empty('Sem despesas nesta seleção.'))}</div>` +
      section(
        'Movimentos financeiros',
        table(
          ['Data', 'Descrição', 'Categoria', 'Tipo', 'Montante', ''],
          batch(rows).map(
            (x) =>
              `<tr><td>${date(x.date)}</td><td>${esc(x.description)}</td><td>${esc(x.category)}</td><td>${esc(x.type)}</td><td class="${x.type === 'Receita' ? 'kpi-green' : 'kpi-red'}">${money(x.amount)}</td><td>${actionButtons('transactions', x)}</td></tr>`,
          ),
        ) + pager(rows),
        `<div class="actions"><button class="btn small" data-csv ${rows.length ? '' : 'disabled'}>Exportar CSV</button>${btn('+ Movimento')}</div>`,
      )
    );
  }
  function exportCSV() {
    const cell = (v) => {
      let s = String(v ?? '');
      if (/^\s*[=+@-]/.test(s)) s = "'" + s;
      return '"' + s.replaceAll('"', '""') + '"';
    };
    const records = [
      ['Data', 'Descrição', 'Categoria', 'Tipo', 'Valor (€)'],
      ...monthlyRows().map((x) => [
        x.date,
        x.description,
        x.category,
        x.type,
        Number(x.amount).toFixed(2).replace('.', ','),
      ]),
    ];
    const csv = records.map((row) => row.map(cell).join(';')).join('\r\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }));
    link.download = 'LifeOS-' + (listState.period || today()) + '.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
  }
  function refreshList() {
    const node = document.getElementById('content');
    node.innerHTML = { agency, finance, music, todo }[page]();
  }
  root.addEventListener('change', (e) => {
    const k = e.target.dataset.list;
    if (k) {
      listState[k] = e.target.value;
      listState.offset = 0;
      refreshList();
    }
  });
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.action === 'focus') timerBox();
    if ('dismiss' in d) b.closest('.modal-back')?.remove();
    if (d.action === 'more') {
      root.insertAdjacentHTML(
        'beforeend',
        `<div class="modal-back" id="more"><div class="modal" role="dialog" aria-label="Mais opções"><div class="modal-head"><h2>Mais opções</h2><button class="btn" data-dismiss>×</button></div><div class="quick-options">${tabs
          .slice(4)
          .map(([k, , name]) => `<button class="btn" data-page="${k}">${icon(k)} ${name}</button>`)
          .join('')}</div></div></div>`,
      );
    }

    if (d.minutes) {
      if ((end || left !== duration * 60) && !confirm('Repor a sessão com a nova duração?')) return;
      duration = Number(d.minutes);
      stopClock();
      root.querySelectorAll('[data-minutes]').forEach((n) => n.setAttribute('aria-pressed', String(n === b)));
    }
    if (d.clock === 'reset') stopClock();
    if (d.clock === 'run') {
      if (end) {
        tick();
        end = 0;
        clearInterval(clock);
        clock = null;
      } else {
        if (!left) left = duration * 60;
        end = Date.now() + left * 1000;
        clock = setInterval(tick, 500);
      }
      tick();
    }
    if ('csv' in d) exportCSV();
    if (d.mode || d.batch || 'clear' in d) {
      if ('clear' in d) {
        filter = '';
        Object.assign(listState, { period: '', category: '', kind: '' });
      }
      if (d.mode) listState.task = d.mode;
      listState.offset = d.batch ? listState.offset + Number(d.batch) : 0;
      refreshList();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') root.querySelector('#focusBox,#more')?.remove();
    if (e.key !== 'Tab') return;
    const items = [
      ...root.querySelectorAll('.modal-back :is(button,input,textarea,select,a[href]):not([disabled])'),
    ].filter((n) => n.getClientRects().length);
    if (!items.length) return;
    const last = items[items.length - 1];
    if (
      !items.includes(document.activeElement) ||
      document.activeElement === (e.shiftKey ? items[0] : last)
    ) {
      e.preventDefault();
      (e.shiftKey ? last : items[0]).focus();
    }
  });

  // Atualiza os indicadores temporais sem interromper formulários.
  let lastDay = today();
  setInterval(() => {
    if (
      !window.lifeosSync.ready ||
      document.hidden ||
      root.querySelector('.modal-back') ||
      !root.querySelector('.app') ||
      root.querySelector(':focus')
    )
      return;
    if (page !== 'dashboard' && page !== 'agenda') return;
    const now = today();
    if (lastDay !== now) {
      if (focusDate === lastDay) focusDate = now;
      lastDay = now;
      render();
    } else if (page === 'dashboard') {
      const old = root.querySelector('.overview');
      if (!old) return;
      const next = entries().find(
        (y) =>
          y.day >= now &&
          y.type === 'events' &&
          (y.day > now || !y.time || y.time >= new Date().toTimeString().slice(0, 5)),
      );
      if ((next?.x.id || '') !== old.dataset.upcoming) render();
    }
  }, 60000);
  window.lifeosSync.start({
    get: () => db,
    set: (v) => {
      db = { ...blank(), ...v };
      render();
    },
    render,
  });
  /* PWA_START */ if ('serviceWorker' in navigator && location.protocol.startsWith('http'))
    navigator.serviceWorker.register('./sw.js').catch(() => {});
})();
