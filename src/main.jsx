import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createClient } from '@supabase/supabase-js';
import {
  ArrowRight, CarFront, CheckCircle2, ChevronDown, CircleDollarSign,
  ClipboardList, Copy, Gauge, LogIn, LogOut, MessageCircle, Phone,
  Plus, Search, ShieldCheck, Sparkles, Users, Wallet, X
} from 'lucide-react';
import './styles.css';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;
const BRAND = import.meta.env.VITE_BRAND_NAME || 'AUTO IMPORT';
const PHONE = import.meta.env.VITE_CONTACT_PHONE || '';
const TG = (import.meta.env.VITE_TELEGRAM_USERNAME || '').replace('@', '');
const WA = (import.meta.env.VITE_WHATSAPP_PHONE || '').replace(/\D/g, '');
const money = n => new Intl.NumberFormat('ru-RU').format(Number(n || 0)) + ' ₽';
const date = s => s ? new Date(s).toLocaleDateString('ru-RU') : '—';

function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [view, setView] = useState('home');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [promo, setPromo] = useState(new URLSearchParams(location.search).get('ref') || '');
  const [leadForm, setLeadForm] = useState({name:'', phone:'', messenger:'Telegram', country:'Пока не определился', budget:'', comment:'', consent:false});
  const [login, setLogin] = useState({email:'', password:''});
  const [leads, setLeads] = useState([]);
  const [promos, setPromos] = useState([]);
  const [staff, setStaff] = useState([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('Все');
  const [editing, setEditing] = useState(null);
  const [newPromo, setNewPromo] = useState({code:'', employee_name:'', employee_id:'', reward_per_contract:3000, reward_per_delivery:2000});
  const [showPromoForm, setShowPromoForm] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({data}) => setSession(data.session));
    const {data:{subscription}} = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => { if (session) loadProfile(); else { setProfile(null); setLeads([]); } }, [session]);
  useEffect(() => { if (profile) loadDashboard(); }, [profile]);

  async function loadProfile() {
    const {data, error} = await supabase.from('profiles').select('*').eq('id', session.user.id).single();
    if (error) { setNotice('Аккаунт создан, но профиль не найден. Проверьте настройку профиля в инструкции.'); return; }
    setProfile(data);
    setView('crm');
  }

  async function loadDashboard() {
    const {data: l, error: le} = await supabase.from('leads').select('*, promo_codes(code, employee_name)').order('created_at', {ascending:false});
    if (!le) setLeads(l || []);
    const {data: p} = await supabase.from('promo_codes').select('*').order('created_at', {ascending:false});
    setPromos(p || []);
    if (profile?.role === 'admin') {
      const {data: s} = await supabase.from('profiles').select('id, full_name, role, active').order('full_name');
      setStaff(s || []);
    }
  }

  async function submitLead(e) {
    e.preventDefault();
    if (!supabase) return setNotice('Сначала подключите Supabase по инструкции в README.');
    if (!leadForm.consent) return setNotice('Необходимо согласие на обработку персональных данных.');
    setLoading(true); setNotice('');
    const {data, error} = await supabase.rpc('submit_public_lead', {
      p_name: leadForm.name.trim(), p_phone: leadForm.phone.trim(),
      p_messenger: leadForm.messenger, p_country: leadForm.country,
      p_budget: leadForm.budget.trim() || null, p_comment: leadForm.comment.trim() || null,
      p_promo_code: promo.trim() || null
    });
    setLoading(false);
    if (error) return setNotice(error.message.includes('PROMO') ? 'Промокод не найден или неактивен. Проверьте его написание.' : 'Не удалось отправить заявку. Попробуйте ещё раз или свяжитесь с нами напрямую.');
    setNotice('Заявка отправлена! Мы свяжемся с вами в выбранном мессенджере или по телефону.');
    setLeadForm({name:'', phone:'', messenger:'Telegram', country:'Пока не определился', budget:'', comment:'', consent:false});
  }

  async function signIn(e) {
    e.preventDefault(); if (!supabase) return setNotice('Сначала подключите Supabase по инструкции в README.');
    setLoading(true); const {error} = await supabase.auth.signInWithPassword(login); setLoading(false);
    setNotice(error ? 'Не удалось войти. Проверьте логин и пароль.' : '');
  }
  async function signOut() { await supabase.auth.signOut(); setView('home'); }

  async function updateLead(id, patch) {
    const {error} = await supabase.from('leads').update(patch).eq('id', id);
    if (error) setNotice('Не удалось сохранить изменения.');
    else { setEditing(null); loadDashboard(); }
  }

  async function createPromo(e) {
    e.preventDefault();
    const code = newPromo.code.trim().toUpperCase().replace(/\s+/g,'');
    const {error} = await supabase.from('promo_codes').insert({...newPromo, code});
    if (error) setNotice('Не удалось создать промокод. Возможно, он уже существует.');
    else { setShowPromoForm(false); setNewPromo({code:'', employee_name:'', employee_id:'', reward_per_contract:3000, reward_per_delivery:2000}); loadDashboard(); }
  }

  const filteredLeads = useMemo(() => leads.filter(l => {
    const text = `${l.name} ${l.phone} ${l.promo_codes?.employee_name || ''} ${l.promo_codes?.code || ''}`.toLowerCase();
    return text.includes(query.toLowerCase()) && (statusFilter === 'Все' || l.status === statusFilter);
  }), [leads, query, statusFilter]);

  const stats = useMemo(() => ({
    all: leads.length, fresh: leads.filter(x=>x.status==='Новая').length,
    working: leads.filter(x=>['Связались','Подбор','Расчёт'].includes(x.status)).length,
    contracts: leads.filter(x=>['Договор','Автомобиль получен'].includes(x.status)).length
  }), [leads]);

  const waLink = phone => `https://wa.me/${String(phone || '').replace(/\D/g,'')}`;
  const tgLink = username => `https://t.me/${String(username || '').replace('@','')}`;

  return <div className="app">
    <header className="topbar">
      <a className="brand" href="#" onClick={e=>{e.preventDefault();setView('home')}}><span className="brand-mark"><CarFront size={22}/></span><span>{BRAND}<small>АВТОМОБИЛИ ПОД ЗАКАЗ</small></span></a>
      <nav><a href="#directions">Направления</a><a href="#steps">Как работаем</a><a href="#advantages">Преимущества</a><a href="#contacts">Контакты</a></nav>
      <div className="top-actions">
        {session ? <button className="btn btn-outline small" onClick={()=>setView('crm')}>CRM</button> : <button className="icon-btn" title="Вход для сотрудников" onClick={()=>setView('login')}><LogIn size={19}/></button>}
        {PHONE && <a className="phone-link" href={`tel:${PHONE}`}><Phone size={16}/>{PHONE}</a>}
      </div>
    </header>

    {view === 'home' && <>
      <main>
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow"><span/> ЯПОНИЯ · КИТАЙ · КОРЕЯ</div>
            <h1>АВТОМОБИЛИ<br/>ИЗ АЗИИ.<br/><em>ПОД ЗАКАЗ. ПОД КЛЮЧ.</em></h1>
            <p className="hero-lead">Подберём, проверим и организуем доставку автомобиля из Японии, Китая или Кореи. С понятным расчётом и сопровождением на каждом этапе.</p>
            <div className="hero-buttons"><a className="btn btn-primary" href="#request">Подобрать автомобиль <ArrowRight size={18}/></a></div>
            <div className="hero-points"><span><ShieldCheck size={16}/> Проверка автомобиля</span><span><Gauge size={16}/> Расчёт под ключ</span></div>
          </div>
          <div className="hero-visual"><div className="hero-glow"/><div className="hero-car"><div className="car-label">AUTO IMPORT <span> / ВОСТОЧНОЕ НАПРАВЛЕНИЕ</span></div><div className="car-silhouette"><CarFront size={205} strokeWidth={0.8}/></div><div className="visual-bottom"><span>ПОДБОР</span><span>ПРОВЕРКА</span><span>ДОСТАВКА</span></div></div></div>
        </section>

        <section id="directions" className="section directions-section">
          <div className="section-heading compact-heading"><div className="eyebrow">ТРИ НАПРАВЛЕНИЯ</div><h2>Выбери страну<br/><em>для своего автомобиля</em></h2></div>
          <div className="country-grid">
            <article className="country-card japan"><div className="country-art"><span className="country-symbol">日</span></div><div className="country-info"><div><h3>Япония</h3><p>Аукционы и проверенные автомобили</p></div><span className="country-arrow"><ArrowRight size={18}/></span></div></article>
            <article className="country-card china"><div className="country-art"><span className="country-symbol">中</span></div><div className="country-info"><div><h3>Китай</h3><p>Современные модели и электрокары</p></div><span className="country-arrow"><ArrowRight size={18}/></span></div></article>
            <article className="country-card korea"><div className="country-art"><span className="country-symbol">한</span></div><div className="country-info"><div><h3>Корея</h3><p>Популярные седаны и кроссоверы</p></div><span className="country-arrow"><ArrowRight size={18}/></span></div></article>
          </div>
        </section>

        <section id="steps" className="section process-section">
          <div className="process-intro"><div className="eyebrow">ПОНЯТНЫЙ ПРОЦЕСС</div><h2>Как мы<br/><em>работаем</em></h2><p>От первого обращения до получения автомобиля во Владивостоке.</p><a className="btn btn-burgundy" href="#request">Оставить заявку <ArrowRight size={17}/></a></div>
          <div className="process-grid">{[['01','Заявка','Рассказываешь, какой автомобиль ищешь.'],['02','Подбор','Находим варианты под твои пожелания.'],['03','Расчёт','Согласовываем полную стоимость.'],['04','Доставка','Организуем привоз во Владивосток.']].map(x=><div className="step" key={x[0]}><b>{x[0]}</b><h3>{x[1]}</h3><p>{x[2]}</p></div>)}</div>
        </section>

        <section id="advantages" className="advantages-section"><div className="advantages-title"><span>ПОЧЕМУ МЫ</span><h2>Надёжно<br/>на каждом этапе</h2></div><div className="advantage-item"><ShieldCheck/><strong>Проверка</strong><small>До принятия решения</small></div><div className="advantage-item"><Wallet/><strong>Прозрачный расчёт</strong><small>Понятная стоимость</small></div><div className="advantage-item"><Users/><strong>Личное сопровождение</strong><small>Менеджер на связи</small></div><div className="advantage-item"><CarFront/><strong>Доставка под ключ</strong><small>До Владивостока</small></div></section>

        <section id="request" className="request-section"><div className="request-copy"><div className="eyebrow">НАЧНЁМ С КОНСУЛЬТАЦИИ</div><h2>Какой автомобиль<br/><em>ищем для тебя?</em></h2><p>Оставь контакты и расскажи о своих пожеланиях. Менеджер свяжется с тобой и поможет разобраться с вариантами.</p><div className="request-note"><Sparkles size={18}/> Консультация и предварительное обсуждение — бесплатно.</div></div>
          <form className="lead-form" onSubmit={submitLead}>
            <div className="form-title">Заявка на подбор <span>01 / 01</span></div>
            <label>Как к тебе обращаться<input required minLength="2" placeholder="Имя" value={leadForm.name} onChange={e=>setLeadForm({...leadForm,name:e.target.value})}/></label>
            <label>Номер телефона<input required type="tel" minLength="6" placeholder="+7 900 000-00-00" value={leadForm.phone} onChange={e=>setLeadForm({...leadForm,phone:e.target.value})}/></label>
            <div className="form-row"><label>Удобный мессенджер<select value={leadForm.messenger} onChange={e=>setLeadForm({...leadForm,messenger:e.target.value})}><option>Telegram</option><option>WhatsApp</option><option>Звонок</option></select></label><label>Страна<select value={leadForm.country} onChange={e=>setLeadForm({...leadForm,country:e.target.value})}><option>Пока не определился</option><option>Китай</option><option>Япония</option><option>Корея</option></select></label></div>
            <label>Бюджет, ₽<input placeholder="Например, 1 500 000" value={leadForm.budget} onChange={e=>setLeadForm({...leadForm,budget:e.target.value})}/></label>
            <label>Пожелания<textarea rows="3" placeholder="Марка, модель, год, привод и другие пожелания" value={leadForm.comment} onChange={e=>setLeadForm({...leadForm,comment:e.target.value})}/></label>
            <label className="promo-label">Промокод автошколы<input placeholder="Например, SERGEY" value={promo} onChange={e=>setPromo(e.target.value.toUpperCase())}/><small>Если у тебя есть промокод сотрудника — укажи его здесь.</small></label>
            <label className="consent"><input type="checkbox" checked={leadForm.consent} onChange={e=>setLeadForm({...leadForm,consent:e.target.checked})}/><span>Я согласен(на) на обработку персональных данных и ознакомился(лась) с политикой конфиденциальности.</span></label>
            <button className="btn btn-primary submit" disabled={loading}>{loading?'Отправляем…':'Отправить заявку'} <ArrowRight size={18}/></button>
            {notice && <div className="notice">{notice}</div>}
            <small className="privacy-hint">Нажимая кнопку, ты отправляешь заявку для обратной связи. Не указывай в комментарии паспортные и платёжные данные.</small>
          </form>
        </section>
      </main>
      <footer id="contacts"><div className="brand"><span className="brand-mark"><CarFront size={22}/></span><span>{BRAND}<small>АВТОМОБИЛИ ПОД ЗАКАЗ</small></span></div><p>Китай · Япония · Корея</p><div className="footer-links">{PHONE && <a href={`tel:${PHONE}`}><Phone size={16}/> {PHONE}</a>}{TG && <a href={tgLink(TG)} target="_blank"><MessageCircle size={16}/> Telegram</a>}{WA && <a href={`https://wa.me/${WA}`} target="_blank"><MessageCircle size={16}/> WhatsApp</a>}</div><small>© {new Date().getFullYear()} {BRAND}. Информация на сайте не является публичной офертой.</small></footer>
    </>}

    {view === 'login' && <main className="auth-wrap"><form className="auth-card" onSubmit={signIn}><div className="eyebrow">ЗАКРЫТЫЙ ДОСТУП</div><h2>Вход в <em>CRM</em></h2><p>Для администратора и сотрудников автошколы.</p><label>Email<input type="email" required value={login.email} onChange={e=>setLogin({...login,email:e.target.value})}/></label><label>Пароль<input type="password" required value={login.password} onChange={e=>setLogin({...login,password:e.target.value})}/></label><button className="btn btn-primary submit" disabled={loading}>{loading?'Входим…':'Войти'} <ArrowRight size={18}/></button>{notice&&<div className="notice">{notice}</div>}<button type="button" className="text-button" onClick={()=>setView('home')}>← Вернуться на сайт</button></form></main>}

    {view === 'crm' && <main className="crm-wrap">
      {!session || !profile ? <div className="auth-card"><h2>Доступ закрыт</h2><p>Войдите под аккаунтом сотрудника или администратора.</p><button className="btn btn-primary" onClick={()=>setView('login')}>Перейти ко входу</button></div> : <>
        <div className="crm-head"><div><div className="eyebrow">РАБОЧЕЕ ПРОСТРАНСТВО</div><h2>{profile.role==='admin'?'Панель администратора':'Кабинет сотрудника'}</h2><p>Здравствуйте, {profile.full_name || session.user.email}</p></div><button className="btn btn-outline" onClick={signOut}><LogOut size={16}/> Выйти</button></div>
        <div className="stat-grid"><Stat icon={<ClipboardList/>} label="Всего заявок" value={stats.all}/><Stat icon={<Sparkles/>} label="Новые" value={stats.fresh}/><Stat icon={<Gauge/>} label="В работе" value={stats.working}/><Stat icon={<CheckCircle2/>} label="Договоры" value={stats.contracts}/></div>
        {profile.role==='admin' && <section className="crm-panel"><div className="panel-head"><div><h3>Промокоды и сотрудники</h3><p>Создавай коды и отслеживай результат партнёров.</p></div><button className="btn btn-primary small" onClick={()=>setShowPromoForm(!showPromoForm)}><Plus size={16}/> Новый промокод</button></div>
          {showPromoForm&&<form className="promo-create" onSubmit={createPromo}><input required placeholder="Промокод, например ANNA" value={newPromo.code} onChange={e=>setNewPromo({...newPromo,code:e.target.value.toUpperCase()})}/><input required placeholder="Имя сотрудника" value={newPromo.employee_name} onChange={e=>setNewPromo({...newPromo,employee_name:e.target.value})}/><select required value={newPromo.employee_id} onChange={e=>setNewPromo({...newPromo,employee_id:e.target.value})}><option value="">Назначить сотрудника</option>{staff.filter(s=>s.role==='staff' && s.active).map(s=><option key={s.id} value={s.id}>{s.full_name || s.id}</option>)}</select><input type="number" min="0" placeholder="Бонус за договор" value={newPromo.reward_per_contract} onChange={e=>setNewPromo({...newPromo,reward_per_contract:Number(e.target.value)})}/><input type="number" min="0" placeholder="Бонус за выдачу" value={newPromo.reward_per_delivery} onChange={e=>setNewPromo({...newPromo,reward_per_delivery:Number(e.target.value)})}/><button className="btn btn-primary small">Сохранить</button></form>}
          <div className="promo-grid">{promos.map(p=><div className="promo-card" key={p.id}><div><b>{p.code}</b><span>{p.employee_name}</span></div><button className="icon-btn" title="Копировать ссылку" onClick={()=>navigator.clipboard?.writeText(`${location.origin}/?ref=${p.code}`)}><Copy size={16}/></button><small>Договор: {money(p.reward_per_contract)} · Выдача: {money(p.reward_per_delivery)}</small><span className={p.active?'active-tag':'inactive-tag'}>{p.active?'Активен':'Отключён'}</span></div>)}</div>
          <h4 className="subhead">Аккаунты сотрудников</h4><p className="muted">Создание учётных записей выполняется администратором проекта в Supabase Auth; после этого профиль сотрудника добавляется по инструкции в README.</p>
          <div className="staff-list">{staff.filter(s=>s.role==='staff').map(s=><div key={s.id}><Users size={16}/><span>{s.full_name || s.id}</span><small>{s.active?'Активен':'Отключён'}</small></div>)}</div>
        </section>}
        <section className="crm-panel"><div className="panel-head"><div><h3>Заявки клиентов</h3><p>{profile.role==='admin'?'Все заявки платформы':'Заявки, пришедшие по вашим промокодам'}</p></div><button className="btn btn-outline small" onClick={loadDashboard}>Обновить</button></div>
          <div className="filters"><div className="searchbox"><Search size={16}/><input placeholder="Поиск по имени, телефону или промокоду" value={query} onChange={e=>setQuery(e.target.value)}/></div><select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}>{['Все','Новая','Связались','Подбор','Расчёт','Договор','Автомобиль получен','Неактуально'].map(s=><option key={s}>{s}</option>)}</select></div>
          <div className="table-wrap"><table><thead><tr><th>Клиент</th><th>Контакт</th><th>Источник</th><th>Дата</th><th>Статус</th><th></th></tr></thead><tbody>{filteredLeads.map(l=><tr key={l.id}><td><b>{l.name}</b><small>{l.country} · {l.budget || 'Бюджет не указан'}</small></td><td><a href={`tel:${l.phone}`}>{l.phone}</a><small>{l.messenger || '—'}</small></td><td>{l.promo_codes?.employee_name || 'Прямой переход'}<small>{l.promo_codes?.code || 'Без промокода'}</small></td><td>{date(l.created_at)}</td><td><span className={`status status-${l.status==='Договор'?'green':l.status==='Новая'?'blue':'gray'}`}>{l.status}</span></td><td><button className="btn btn-outline tiny" onClick={()=>setEditing(l)}>Открыть</button></td></tr>)}</tbody></table>{!filteredLeads.length&&<div className="empty">Заявок пока нет. Новые обращения появятся здесь.</div>}</div>
        </section>
        {editing&&<div className="modal-backdrop" onClick={()=>setEditing(null)}><div className="modal" onClick={e=>e.stopPropagation()}><div className="modal-head"><h3>Карточка клиента</h3><button className="icon-btn" onClick={()=>setEditing(null)}><X/></button></div><h2>{editing.name}</h2><p className="muted">{editing.phone} · {editing.messenger}</p>{editing.comment && <div className="customer-wishes"><strong>Пожелания клиента</strong><p>{editing.comment}</p></div>}<div className="quick-actions"><a className="btn btn-outline small" href={`tel:${editing.phone}`}><Phone size={15}/> Позвонить</a>{editing.messenger==='WhatsApp'&&<a className="btn btn-outline small" href={waLink(editing.phone)} target="_blank"><MessageCircle size={15}/> WhatsApp</a>}{editing.messenger==='Telegram'&&<button className="btn btn-outline small" onClick={()=>navigator.clipboard?.writeText(editing.phone)}><Copy size={15}/> Копировать телефон</button>}</div><label>Статус<select value={editing.status} onChange={e=>setEditing({...editing,status:e.target.value})}>{['Новая','Связались','Подбор','Расчёт','Договор','Автомобиль получен','Неактуально'].map(s=><option key={s}>{s}</option>)}</select></label><label>Комментарий менеджера<textarea rows="4" value={editing.manager_note||''} onChange={e=>setEditing({...editing,manager_note:e.target.value})}/></label><button className="btn btn-primary submit" onClick={()=>updateLead(editing.id,{status:editing.status,manager_note:editing.manager_note})}>Сохранить изменения</button></div></div>}
      </>}
    </main>}
    {notice && view==='home' && <div className="toast" role="status">{notice}<button onClick={()=>setNotice('')}><X size={15}/></button></div>}
  </div>;
}

function Stat({icon,label,value}) { return <div className="stat-card"><span>{icon}</span><div><strong>{value}</strong><small>{label}</small></div></div> }

createRoot(document.getElementById('root')).render(<App/>);
