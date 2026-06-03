import { useState, useEffect, useCallback } from 'react';
import { supabase } from './supabase';

// ── Helpers ───────────────────────────────────────────────────────────────────
const todayStr    = () => new Date().toISOString().slice(0, 10);
const addDays     = (s, n) => { const d = new Date(s+'T00:00:00'); d.setDate(d.getDate()+n); return d.toISOString().slice(0,10); };
const daysBetween = (a, b) => Math.floor((new Date(b+'T00:00:00') - new Date(a+'T00:00:00')) / 86400000);
const fmtDay      = (d) => new Date(d+'T00:00:00').toLocaleDateString('en-AU', { weekday:'short', day:'numeric', month:'short' });
const isoWeek     = (d) => { const dt = new Date(d+'T00:00:00'); const day=(dt.getDay()+6)%7; dt.setDate(dt.getDate()-day); return dt.toISOString().slice(0,10); };
const isoWeekNum  = (ds) => { const d=new Date(ds+'T00:00:00'); d.setDate(d.getDate()+4-(d.getDay()||7)); return Math.ceil((((d-new Date(d.getFullYear(),0,1))/86400000)+1)/7); };

const DEFAULT_TARGETS = { calls:40, appts:5, connections:10 };
const MOOD_OPTIONS    = ['🔥','💪','😐','😓','🤒'];
const ASSOC_COLORS    = ['#C8A96E','#5A9ED4','#7CBF7C','#C87B6E','#9E7CBF','#D4915A','#7BB8BF','#D45A9E'];
const MONTH_NAMES     = ['January','February','March','April','May','June','July','August','September','October','November','December'];

// ── Root App ──────────────────────────────────────────────────────────────────
export default function App() {
  const [associates, setAssociates] = useState([]);
  const [logs, setLogs]             = useState({});
  const [view, setView]             = useState('home');
  const [activeId, setActiveId]     = useState(null);
  const [diaryDate, setDiaryDate]   = useState(todayStr());
  const [loading, setLoading]       = useState(true);
  const [addModal, setAddModal]     = useState(false);
  const [editTarget, setEditTarget] = useState(null);

  // ── Load from Supabase ──
  const loadData = useCallback(async () => {
    const [{ data: assocData }, { data: logData }] = await Promise.all([
      supabase.from('associates').select('*').order('created_at'),
      supabase.from('logs').select('*'),
    ]);
    if (assocData) setAssociates(assocData.map(a => ({ ...a, targets: a.targets || DEFAULT_TARGETS })));
    if (logData) {
      const map = {};
      logData.forEach(l => { map[`${l.associate_id}_${l.date}`] = { calls:l.calls, appts:l.appts, connections:l.connections, mood:l.mood||'', note:l.note||'' }; });
      setLogs(map);
    }
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  // Poll every 30s
  useEffect(() => {
    const id = setInterval(loadData, 30000);
    return () => clearInterval(id);
  }, [loadData]);

  // ── CRUD ──
  const getLog = (assocId, date) => logs[`${assocId}_${date}`] || { calls:0, appts:0, connections:0, mood:'', note:'' };

  const setLog = async (assocId, date, data) => {
    setLogs(p => ({ ...p, [`${assocId}_${date}`]: data }));
    await supabase.from('logs').upsert({
      associate_id: assocId, date,
      calls: Number(data.calls)||0, appts: Number(data.appts)||0,
      connections: Number(data.connections)||0, mood: data.mood||'', note: data.note||''
    }, { onConflict: 'associate_id,date' });
  };

  const addAssociate = async (a) => {
    const initials = a.name.trim().split(' ').map(w=>w[0]).join('').slice(0,2).toUpperCase();
    const { data } = await supabase.from('associates').insert({
      name: a.name, agent: a.agent, start_date: a.startDate,
      color: a.color, initials, targets: a.targets || DEFAULT_TARGETS
    }).select().single();
    if (data) setAssociates(p => [...p, { ...data, targets: data.targets || DEFAULT_TARGETS }]);
    setAddModal(false);
  };

  const editAssociate = async (a) => {
    const initials = a.name.trim().split(' ').map(w=>w[0]).join('').slice(0,2).toUpperCase();
    await supabase.from('associates').update({
      name: a.name, agent: a.agent, start_date: a.startDate,
      color: a.color, initials, targets: a.targets
    }).eq('id', a.id);
    setAssociates(p => p.map(x => x.id===a.id ? { ...a, initials } : x));
    setEditTarget(null);
  };

  const deleteAssociate = async (id) => {
    await supabase.from('logs').delete().eq('associate_id', id);
    await supabase.from('associates').delete().eq('id', id);
    setAssociates(p => p.filter(x => x.id!==id));
    setEditTarget(null);
    if (activeId === id) { setActiveId(null); setView('home'); }
  };

  const weekStats = (assocId) => {
    const ws = isoWeek(todayStr());
    let calls=0, appts=0, connections=0;
    for (let i=0; i<7; i++) {
      const d = addDays(ws, i); if (d > todayStr()) break;
      const l = logs[`${assocId}_${d}`]||{};
      calls+=Number(l.calls)||0; appts+=Number(l.appts)||0; connections+=Number(l.connections)||0;
    }
    return { calls, appts, connections };
  };

  const allTime = (assocId) => {
    let calls=0, appts=0, connections=0;
    Object.entries(logs).forEach(([k,v]) => {
      if (k.startsWith(assocId+'_')) { calls+=Number(v.calls)||0; appts+=Number(v.appts)||0; connections+=Number(v.connections)||0; }
    });
    return { calls, appts, connections };
  };

  const assoc = associates.find(a => a.id === activeId);

  if (loading) return (
    <div style={{ background:'#0B0B0D', minHeight:'100vh', display:'flex', alignItems:'center', justifyContent:'center', color:'#555', fontFamily:'sans-serif' }}>
      Loading…
    </div>
  );

  return (
    <div style={{ fontFamily:"'Barlow',sans-serif", background:'#0B0B0D', minHeight:'100vh', color:'#E8E3DA', maxWidth:480, margin:'0 auto' }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Barlow:wght@300;400;500;600;700;800&family=Barlow+Condensed:wght@400;500;600;700;800&display=swap');
        *{box-sizing:border-box;margin:0;padding:0;}
        ::-webkit-scrollbar{width:2px;} ::-webkit-scrollbar-thumb{background:#222;}
        .mono{font-family:'Barlow Condensed',sans-serif;letter-spacing:.5px;}
        input,select,textarea{font-family:'Barlow',sans-serif;background:#111113;border:1px solid #1E1E22;color:#E8E3DA;border-radius:8px;padding:11px 14px;font-size:14px;outline:none;width:100%;transition:border-color .15s;}
        input:focus,select:focus,textarea:focus{border-color:#333;}
        select option{background:#111113;}
        .overlay{position:fixed;inset:0;background:rgba(0,0,0,.82);z-index:200;display:flex;align-items:flex-end;justify-content:center;backdrop-filter:blur(8px);}
        .sheet{background:#111113;border:1px solid #1E1E22;border-radius:18px 18px 0 0;padding:28px 22px 40px;width:100%;max-width:480px;max-height:90vh;overflow-y:auto;}
        @keyframes slideUp{from{transform:translateY(30px);opacity:0}to{transform:translateY(0);opacity:1}}
        @keyframes fadeIn{from{opacity:0}to{opacity:1}}
        @keyframes pulse{0%,100%{opacity:1}50%{opacity:.3}}
        .su{animation:slideUp .24s ease both;}
        .fi{animation:fadeIn .2s ease both;}
        .num-btn{background:#161618;border:1px solid #1E1E22;border-radius:8px;cursor:pointer;color:#888;font-size:18px;font-family:'Barlow',sans-serif;display:flex;align-items:center;justify-content:center;transition:all .15s;user-select:none;}
        .num-btn:hover{background:#1E1E22;color:#DDD;}
        .num-btn:active{background:#252528;transform:scale(.95);}
        .tab{cursor:pointer;padding:8px 12px;border-radius:8px;font-size:11px;font-weight:600;transition:all .15s;font-family:'Barlow Condensed',sans-serif;letter-spacing:.5px;}
        .tab:hover{background:#141416;}
        .assoc-row{display:flex;align-items:center;gap:14px;padding:16px 18px;background:#0F0F11;border:1px solid #1A1A1C;border-radius:12px;cursor:pointer;transition:all .18s;}
        .assoc-row:hover{border-color:#2A2A2C;transform:translateY(-1px);}
        .diary-day{border-radius:7px;padding:6px 2px;text-align:center;transition:all .15s;cursor:pointer;}
        .diary-day:hover{background:#161618;}
      `}</style>

      {/* ── HOME ── */}
      {view === 'home' && (
        <div className="fi" style={{ padding:'0 0 100px' }}>
          <div style={{ padding:'24px 20px 16px', borderBottom:'1px solid #141416' }}>
            <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between' }}>
              <div>
                <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:8 }}>
                  <img src="https://eastellandco.com/wp-content/uploads/2022/12/eastellandco-logo.png"
                    alt="Eastell and Co" style={{ height:28, objectFit:'contain', filter:'brightness(0) invert(1)' }} />
                </div>
                <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                  <h1 style={{ fontSize:20, fontWeight:800, letterSpacing:.5 }}>Prospecting Tracker</h1>
                  <div style={{ display:'flex', alignItems:'center', gap:4, background:'#0D1A0D', border:'1px solid #1A3A1A', borderRadius:10, padding:'2px 8px' }}>
                    <div style={{ width:5, height:5, borderRadius:'50%', background:'#5A9E5A', animation:'pulse 2s infinite' }} />
                    <span className="mono" style={{ fontSize:9, color:'#5A9E5A', letterSpacing:1 }}>LIVE</span>
                  </div>
                </div>
              </div>
              <button onClick={() => setAddModal(true)}
                style={{ background:'#C8A96E', color:'#0B0B0D', border:'none', borderRadius:10, width:40, height:40, fontSize:22, cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center' }}>+</button>
            </div>
            <div className="mono" style={{ fontSize:12, color:'#555', marginTop:8 }}>
              <span>{new Date().toLocaleDateString('en-AU', { weekday:'long', day:'numeric', month:'long' })}</span>
              <span style={{ color:'#555', margin:'0 6px' }}>·</span>
              <span>Sunshine Coast</span>
            </div>
          </div>

          <div style={{ padding:'16px', display:'flex', flexDirection:'column', gap:10 }}>
            {associates.map(a => {
              const today = getLog(a.id, todayStr());
              const days  = daysBetween(a.start_date, todayStr());
              const todayLogged = today.calls>0 || today.appts>0 || today.connections>0;
              return (
                <div key={a.id}>
                  <div className="assoc-row" onClick={() => { setActiveId(a.id); setDiaryDate(todayStr()); setView('detail'); }}>
                    <div style={{ width:44, height:44, borderRadius:10, background:a.color+'20', border:`2px solid ${a.color}40`,
                      display:'flex', alignItems:'center', justifyContent:'center', fontSize:13, fontWeight:800, color:a.color, flexShrink:0 }}>
                      {a.initials}
                    </div>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:3 }}>
                        <span style={{ fontWeight:700, fontSize:15 }}>{a.name}</span>
                        {todayLogged && <span style={{ fontSize:8, background:a.color+'20', color:a.color, border:`1px solid ${a.color}30`, padding:'1px 7px', borderRadius:10, fontFamily:"'Barlow Condensed',sans-serif" }}>LOGGED</span>}
                      </div>
                      <div className="mono" style={{ fontSize:11, color:'#555', marginBottom:6 }}>→ {a.agent} · Day {Math.max(1,days+1)}</div>
                      <div style={{ background:'#141416', borderRadius:3, height:3, overflow:'hidden' }}>
                        <div style={{ height:'100%', background:a.color, width:Math.min(100,Math.round((days+1)/365*100))+'%', transition:'width .5s' }} />
                      </div>
                    </div>
                    <div style={{ display:'flex', flexDirection:'column', alignItems:'flex-end', gap:6, flexShrink:0 }}>
                      <div style={{ display:'flex', gap:10 }}>
                        <Stat icon="📞" val={today.calls} color={a.color} />
                        <Stat icon="📅" val={today.appts} color={a.color} />
                        <Stat icon="🤝" val={today.connections} color={a.color} />
                      </div>
                      <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                        <div className="mono" style={{ fontSize:9, color:'#333' }}>today</div>
                        <div onClick={e=>{ e.stopPropagation(); setEditTarget(a); }}
                          style={{ fontSize:13, color:'#444', cursor:'pointer', padding:'2px 6px', borderRadius:5, background:'#141416', border:'1px solid #1E1E22' }}>✏️</div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {associates.length > 0 && (
            <div style={{ margin:'8px 16px 0', background:'#0F0F11', border:'1px solid #1A1A1C', borderRadius:12, padding:'16px 18px' }}>
              <div className="mono" style={{ fontSize:10, color:'#444', marginBottom:12, letterSpacing:1 }}>THIS WEEK · TEAM TOTAL</div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:12 }}>
                {[
                  { label:'CALLS',       icon:'📞', val: associates.reduce((s,a)=>s+weekStats(a.id).calls,0) },
                  { label:'APPTS',       icon:'📅', val: associates.reduce((s,a)=>s+weekStats(a.id).appts,0) },
                  { label:'CONNECTIONS', icon:'🤝', val: associates.reduce((s,a)=>s+weekStats(a.id).connections,0) },
                ].map(t => (
                  <div key={t.label} style={{ textAlign:'center' }}>
                    <div style={{ fontSize:24, fontWeight:800, color:'#E8E3DA' }}>{t.val}</div>
                    <div className="mono" style={{ fontSize:9, color:'#444', marginTop:2 }}>{t.icon} {t.label}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── DETAIL ── */}
      {view === 'detail' && assoc && (() => {
        const log     = getLog(assoc.id, diaryDate);
        const isToday = diaryDate === todayStr();
        const ws      = weekStats(assoc.id);
        const at      = allTime(assoc.id);
        const days    = daysBetween(assoc.start_date, todayStr());
        const weekNum = Math.floor(days/7)+1;
        const targets = assoc.targets || DEFAULT_TARGETS;

        const update    = (field, val) => setLog(assoc.id, diaryDate, { ...getLog(assoc.id, diaryDate), [field]: val });
        const increment = (field) => { const c=getLog(assoc.id,diaryDate); setLog(assoc.id,diaryDate,{...c,[field]:(Number(c[field])||0)+1}); };
        const decrement = (field) => { const c=getLog(assoc.id,diaryDate); setLog(assoc.id,diaryDate,{...c,[field]:Math.max(0,(Number(c[field])||0)-1)}); };

        return (
          <div className="fi" style={{ padding:'0 0 100px' }}>
            <div style={{ padding:'20px 18px 16px', borderBottom:'1px solid #141416' }}>
              <button onClick={() => setView('home')}
                style={{ background:'none', border:'none', color:'#555', cursor:'pointer', fontSize:13, fontFamily:"'Barlow',sans-serif", marginBottom:14 }}>
                ← All associates
              </button>
              <div style={{ display:'flex', alignItems:'center', gap:14 }}>
                <div style={{ width:48, height:48, borderRadius:11, background:assoc.color+'20', border:`2px solid ${assoc.color}50`,
                  display:'flex', alignItems:'center', justifyContent:'center', fontSize:15, fontWeight:800, color:assoc.color, flexShrink:0 }}>
                  {assoc.initials}
                </div>
                <div style={{ flex:1 }}>
                  <h2 style={{ fontSize:19, fontWeight:800 }}>{assoc.name}</h2>
                  <div className="mono" style={{ fontSize:11, color:'#555' }}>→ {assoc.agent}</div>
                </div>
                <button onClick={() => setView('diary')}
                  style={{ background:'#141416', border:'1px solid #1E1E22', color:'#888', padding:'7px 13px', borderRadius:8, fontSize:11, cursor:'pointer', fontFamily:"'Barlow Condensed',sans-serif" }}>
                  DIARY
                </button>
              </div>
              <div className="mono" style={{ fontSize:10, color:'#555', marginTop:12 }}>Day {Math.max(1,days+1)} in role · Week {weekNum}</div>
            </div>

            <div style={{ display:'flex', alignItems:'center', borderBottom:'1px solid #0F0F0F' }}>
              <button onClick={() => setDiaryDate(addDays(diaryDate,-1))}
                style={{ background:'none', border:'none', color:'#555', cursor:'pointer', padding:'14px 20px', fontSize:16 }}>←</button>
              <div style={{ flex:1, textAlign:'center', fontWeight:700, fontSize:14 }}>{isToday ? 'Today' : fmtDay(diaryDate)}</div>
              <button onClick={() => diaryDate<todayStr()&&setDiaryDate(addDays(diaryDate,1))}
                style={{ background:'none', border:'none', color:diaryDate>=todayStr()?'#222':'#555', cursor:diaryDate>=todayStr()?'default':'pointer', padding:'14px 20px', fontSize:16 }}>→</button>
            </div>

            <div style={{ padding:'20px 16px', display:'flex', flexDirection:'column', gap:12 }}>
              {[
                { field:'calls',       label:'Calls',        icon:'📞', color:'#5A9ED4', wk:ws.calls,       at:at.calls,       tgt:targets.calls },
                { field:'appts',       label:'Appointments', icon:'📅', color:'#7CBF7C', wk:ws.appts,       at:at.appts,       tgt:targets.appts },
                { field:'connections', label:'Connections',  icon:'🤝', color:'#C8A96E', wk:ws.connections, at:at.connections, tgt:targets.connections },
              ].map(f => (
                <div key={f.field} style={{ background:'#0F0F11', border:'1px solid #1A1A1C', borderRadius:14, padding:'18px 20px', display:'flex', alignItems:'center', gap:16 }}>
                  <div style={{ fontSize:26 }}>{f.icon}</div>
                  <div style={{ flex:1 }}>
                    <div style={{ fontWeight:700, fontSize:15 }}>{f.label}</div>
                    <div className="mono" style={{ fontSize:10, color:'#444', marginTop:2 }}>
                      week: {f.wk}/{f.tgt} · all time: {f.at}
                    </div>
                    <div style={{ background:'#141416', borderRadius:3, height:3, overflow:'hidden', marginTop:6 }}>
                      <div style={{ height:'100%', background:f.color, width:Math.min(100,f.tgt>0?Math.round(f.wk/f.tgt*100):0)+'%', transition:'width .4s' }} />
                    </div>
                  </div>
                  <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                    <button className="num-btn" style={{ width:36, height:36 }} onClick={() => decrement(f.field)}>−</button>
                    <div style={{ fontSize:30, fontWeight:800, color:f.color, minWidth:44, textAlign:'center', lineHeight:1 }}>{Number(log[f.field])||0}</div>
                    <button className="num-btn" style={{ width:36, height:36 }} onClick={() => increment(f.field)}>+</button>
                  </div>
                </div>
              ))}

              <div style={{ background:'#0F0F11', border:'1px solid #1A1A1C', borderRadius:14, padding:'16px 20px' }}>
                <div style={{ fontWeight:700, fontSize:13, marginBottom:12, color:'#888' }}>How was today?</div>
                <div style={{ display:'flex', gap:8 }}>
                  {MOOD_OPTIONS.map(m => (
                    <div key={m} onClick={() => update('mood', log.mood===m?'':m)}
                      style={{ flex:1, textAlign:'center', padding:'10px 0', borderRadius:10, cursor:'pointer', fontSize:22,
                        background:log.mood===m?'#1E1E22':'#0D0D0F', border:`1px solid ${log.mood===m?'#2A2A2C':'#141416'}` }}>
                      {m}
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ background:'#0F0F11', border:'1px solid #1A1A1C', borderRadius:14, padding:'16px 20px' }}>
                <div style={{ fontWeight:700, fontSize:13, marginBottom:10, color:'#888' }}>Quick note</div>
                <textarea rows={2} placeholder="Any highlights, hot leads, follow-ups needed…"
                  value={log.note||''} onChange={e=>update('note',e.target.value)}
                  style={{ background:'transparent', border:'none', padding:0, fontSize:14, lineHeight:1.6, resize:'none', color:'#DDD8CF' }} />
              </div>

              <div style={{ background:'#0F0F11', border:'1px solid #1A1A1C', borderRadius:14, padding:'16px 20px' }}>
                <div className="mono" style={{ fontSize:10, color:'#444', marginBottom:14, letterSpacing:1 }}>WEEK {weekNum} · 7-DAY VIEW</div>
                <WeekStrip assocId={assoc.id} logs={logs} color={assoc.color} diaryDate={diaryDate} onSelect={setDiaryDate} />
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── DIARY ── */}
      {view === 'diary' && assoc && <DiaryView assoc={assoc} logs={logs} onSelectDate={d=>{setDiaryDate(d);setView('detail');}} onBack={()=>setView('detail')} />}

      {/* ── REPORTS ── */}
      {view === 'reports' && <ReportsView associates={associates} logs={logs} />}

      {/* ── BOTTOM NAV ── */}
      <div style={{ position:'fixed', bottom:0, left:'50%', transform:'translateX(-50%)', width:'100%', maxWidth:480,
        background:'rgba(11,11,13,.95)', borderTop:'1px solid #141416', padding:'10px 20px 20px',
        display:'flex', justifyContent:'space-around', backdropFilter:'blur(12px)', zIndex:100 }}>
        {[
          { id:'home',    label:'Team',    icon:'👥' },
          { id:'reports', label:'Reports', icon:'📈' },
          ...(assoc ? [{ id:'detail', label:assoc.name.split(' ')[0], icon:'📊' }, { id:'diary', label:'Diary', icon:'📅' }] : [])
        ].map(t => (
          <div key={t.id} className="tab" style={{ color:view===t.id?'#E8E3DA':'#444', flex:1, textAlign:'center' }} onClick={() => setView(t.id)}>
            <div style={{ fontSize:20 }}>{t.icon}</div>
            <div style={{ fontSize:10, marginTop:3, fontWeight:view===t.id?700:400 }}>{t.label}</div>
          </div>
        ))}
      </div>

      {addModal  && <AddModal  onSave={addAssociate}  onClose={() => setAddModal(false)} />}
      {editTarget && <EditModal associate={editTarget} onSave={editAssociate} onDelete={deleteAssociate} onClose={() => setEditTarget(null)} />}
    </div>
  );
}

// ── Shared components ─────────────────────────────────────────────────────────
function Stat({ icon, val, color }) {
  return (
    <div style={{ textAlign:'center' }}>
      <div style={{ fontWeight:800, fontSize:18, color:val>0?color:'#2A2A2C', lineHeight:1 }}>{val||0}</div>
      <div style={{ fontSize:11 }}>{icon}</div>
    </div>
  );
}

function WeekStrip({ assocId, logs, color, diaryDate, onSelect }) {
  const today = todayStr(), ws = isoWeek(today);
  const days  = Array.from({length:7}, (_,i) => addDays(ws,i));
  return (
    <div style={{ display:'grid', gridTemplateColumns:'repeat(7,1fr)', gap:4 }}>
      {days.map(d => {
        const l = logs[`${assocId}_${d}`]||{};
        const total = (Number(l.calls)||0)+(Number(l.appts)||0)+(Number(l.connections)||0);
        const isToday=d===today, isFuture=d>today, isActive=d===diaryDate;
        return (
          <div key={d} onClick={() => !isFuture && onSelect(d)}
            style={{ borderRadius:7, padding:'8px 3px', textAlign:'center', cursor:isFuture?'default':'pointer',
              background:isActive?color+'25':total>0?color+'15':'#0D0D0F',
              border:`1px solid ${isActive?color+'50':total>0?color+'25':'#141416'}`,
              opacity:isFuture?.3:1 }}>
            <div className="mono" style={{ fontSize:9, color:isActive?color:isToday?'#888':'#444', fontWeight:isToday?700:400 }}>
              {new Date(d+'T00:00:00').toLocaleDateString('en-AU',{weekday:'short'}).slice(0,1)}
            </div>
            <div style={{ fontWeight:800, fontSize:16, color:total>0?color:'#222', marginTop:4 }}>{total||'·'}</div>
          </div>
        );
      })}
    </div>
  );
}

// ── Diary (full year calendar) ────────────────────────────────────────────────
function DiaryView({ assoc, logs, onSelectDate, onBack }) {
  const [calYear, setCalYear] = useState(new Date().getFullYear());
  const months = Array.from({length:12}, (_,m) => {
    const first = (new Date(calYear,m,1).getDay()+6)%7;
    const daysInM = new Date(calYear,m+1,0).getDate();
    const cells = [...Array(first).fill(null), ...Array.from({length:daysInM},(_,i)=>`${calYear}-${String(m+1).padStart(2,'0')}-${String(i+1).padStart(2,'0')}`)];
    const rows = []; for(let i=0;i<cells.length;i+=7) rows.push(cells.slice(i,i+7));
    return { m, rows };
  });

  return (
    <div className="fi" style={{ padding:'0 0 100px' }}>
      <div style={{ padding:'20px 18px 16px', borderBottom:'1px solid #141416' }}>
        <button onClick={onBack} style={{ background:'none', border:'none', color:'#555', cursor:'pointer', fontSize:13, marginBottom:14 }}>← Back</button>
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between' }}>
          <div>
            <h2 style={{ fontSize:19, fontWeight:800 }}>{assoc.name}</h2>
            <div className="mono" style={{ fontSize:10, color:'#555' }}>Day {Math.max(1,daysBetween(assoc.start_date,todayStr())+1)} in role</div>
          </div>
          <div style={{ display:'flex', alignItems:'center', gap:8 }}>
            <button onClick={()=>setCalYear(y=>y-1)} style={{ background:'#0F0F11', border:'1px solid #1A1A1C', color:'#888', padding:'6px 10px', borderRadius:7, cursor:'pointer', fontSize:13 }}>←</button>
            <span style={{ fontWeight:800, fontSize:15, minWidth:40, textAlign:'center' }}>{calYear}</span>
            <button onClick={()=>setCalYear(y=>y+1)} style={{ background:'#0F0F11', border:'1px solid #1A1A1C', color:'#888', padding:'6px 10px', borderRadius:7, cursor:'pointer', fontSize:13 }}>→</button>
          </div>
        </div>
      </div>
      <div style={{ padding:'16px', display:'flex', flexDirection:'column', gap:22 }}>
        {months.map(({ m, rows }) => (
          <div key={m}>
            <div style={{ fontWeight:800, fontSize:14, marginBottom:8 }}>{MONTH_NAMES[m]}</div>
            <div style={{ display:'grid', gridTemplateColumns:'22px repeat(7,1fr)', gap:2, marginBottom:3 }}>
              <div className="mono" style={{ fontSize:8, color:'#222', textAlign:'center' }}>W</div>
              {['M','T','W','T','F','S','S'].map((d,i)=><div key={i} className="mono" style={{ textAlign:'center', fontSize:9, color:'#2A2A2C', padding:'3px 0' }}>{d}</div>)}
            </div>
            {rows.map((row, ri) => {
              const wn = row.find(Boolean) ? isoWeekNum(row.find(Boolean)) : '';
              return (
                <div key={ri} style={{ display:'grid', gridTemplateColumns:'22px repeat(7,1fr)', gap:2, marginBottom:2 }}>
                  <div className="mono" style={{ fontSize:8, color:'#252528', display:'flex', alignItems:'center', justifyContent:'center' }}>{wn}</div>
                  {row.map((ds, ci) => {
                    if (!ds) return <div key={ci} />;
                    const l = logs[`${assoc.id}_${ds}`]||{};
                    const total = (Number(l.calls)||0)+(Number(l.appts)||0)+(Number(l.connections)||0);
                    const isToday=ds===todayStr(), isFuture=ds>todayStr(), d2=parseInt(ds.slice(-2));
                    const intensity = total>0 ? Math.min(1,total/15) : 0;
                    return (
                      <div key={ds} className="diary-day" onClick={() => !isFuture && onSelectDate(ds)}
                        style={{ opacity:isFuture?.22:1,
                          background:total>0?`${assoc.color}${Math.round(intensity*55+12).toString(16).padStart(2,'0')}`:isToday?'#161618':'transparent',
                          border:`1px solid ${isToday?assoc.color+'55':total>0?assoc.color+'28':'transparent'}` }}>
                        <div className="mono" style={{ fontSize:9, color:isToday?assoc.color:total>0?'#999':'#252528', fontWeight:isToday?700:400, textAlign:'center' }}>{d2}</div>
                        {total>0 && <div className="mono" style={{ fontSize:7, color:assoc.color+'BB', marginTop:1, textAlign:'center' }}>{total}</div>}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Reports ───────────────────────────────────────────────────────────────────
function ReportsView({ associates, logs }) {
  const [tab, setTab]               = useState('daily');
  const [reportDate, setReportDate] = useState(todayStr());
  const [reportMonth, setReportMonth] = useState(todayStr().slice(0,7));

  const sumFor = (assocId, dates) => {
    let calls=0,appts=0,connections=0;
    dates.forEach(d=>{ const l=logs[`${assocId}_${d}`]||{}; calls+=Number(l.calls)||0; appts+=Number(l.appts)||0; connections+=Number(l.connections)||0; });
    return {calls,appts,connections};
  };
  const weekDates  = (anchor) => { const ws=isoWeek(anchor); return Array.from({length:7},(_,i)=>addDays(ws,i)).filter(d=>d<=todayStr()); };
  const monthDates = (ym) => { const [y,m]=ym.split('-').map(Number), days=new Date(y,m,0).getDate(); return Array.from({length:days},(_,i)=>`${ym}-${String(i+1).padStart(2,'0')}`).filter(d=>d<=todayStr()); };
  const targetsOf  = (a) => a.targets || DEFAULT_TARGETS;
  const navBtn     = { background:'#0F0F11', border:'1px solid #1A1A1C', color:'#888', padding:'7px 13px', borderRadius:7, cursor:'pointer', fontSize:13, fontFamily:"'Barlow',sans-serif" };

  return (
    <div className="fi" style={{ padding:'0 0 100px' }}>
      <div style={{ padding:'20px 18px 0', borderBottom:'1px solid #141416' }}>
        <h1 style={{ fontSize:20, fontWeight:800, marginBottom:14 }}>Reports</h1>
        <div style={{ display:'flex', borderBottom:'1px solid #0F0F0F' }}>
          {[{id:'daily',l:'Daily'},{id:'weekly',l:'Weekly'},{id:'monthly',l:'Monthly'}].map(t=>(
            <div key={t.id} onClick={()=>setTab(t.id)}
              style={{ flex:1, textAlign:'center', padding:'10px 0', cursor:'pointer', fontWeight:tab===t.id?700:400,
                fontSize:13, color:tab===t.id?'#E8E3DA':'#555', borderBottom:`2px solid ${tab===t.id?'#C8A96E':'transparent'}` }}>
              {t.l}
            </div>
          ))}
        </div>
      </div>

      <div style={{ padding:'20px 16px' }}>
        {/* DAILY */}
        {tab==='daily' && (() => {
          const totals = associates.map(a=>({...a,...sumFor(a.id,[reportDate])}));
          return (
            <div>
              <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:20 }}>
                <button onClick={()=>setReportDate(addDays(reportDate,-1))} style={navBtn}>←</button>
                <div style={{ flex:1, textAlign:'center' }}>
                  <div style={{ fontWeight:800, fontSize:15 }}>{reportDate===todayStr()?'Today':fmtDay(reportDate)}</div>
                  <div className="mono" style={{ fontSize:10, color:'#555' }}>Daily Report</div>
                </div>
                <button onClick={()=>reportDate<todayStr()&&setReportDate(addDays(reportDate,1))}
                  style={{ ...navBtn, color:reportDate>=todayStr()?'#222':'#888' }}>→</button>
              </div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:10, marginBottom:20 }}>
                {[{l:'CALLS',v:totals.reduce((s,a)=>s+a.calls,0),c:'#5A9ED4'},{l:'APPTS',v:totals.reduce((s,a)=>s+a.appts,0),c:'#7CBF7C'},{l:'CONNECTIONS',v:totals.reduce((s,a)=>s+a.connections,0),c:'#C8A96E'}].map(t=>(
                  <div key={t.l} style={{ background:'#0F0F11', border:`1px solid ${t.c}22`, borderRadius:12, padding:'14px 8px', textAlign:'center' }}>
                    <div style={{ fontSize:26, fontWeight:800, color:t.c }}>{t.v}</div>
                    <div className="mono" style={{ fontSize:9, color:'#555', marginTop:2 }}>{t.l}</div>
                  </div>
                ))}
              </div>
              {totals.map(a => (
                <div key={a.id} style={{ background:'#0F0F11', border:'1px solid #1A1A1C', borderRadius:12, padding:'14px 16px', marginBottom:8 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:10 }}>
                    <div style={{ width:32, height:32, borderRadius:7, background:a.color+'22', border:`1.5px solid ${a.color}44`, display:'flex', alignItems:'center', justifyContent:'center', fontSize:11, fontWeight:800, color:a.color }}>{a.initials}</div>
                    <div style={{ flex:1 }}>
                      <div style={{ fontWeight:700, fontSize:13 }}>{a.name}</div>
                      <div className="mono" style={{ fontSize:9, color:'#555' }}>Day {Math.max(1,daysBetween(a.start_date,todayStr())+1)} · → {a.agent}</div>
                    </div>
                    <div style={{ fontWeight:800, fontSize:18, color:(a.calls+a.appts+a.connections)>0?a.color:'#2A2A2C' }}>{a.calls+a.appts+a.connections}</div>
                  </div>
                  <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:8 }}>
                    {[{l:'Calls',v:a.calls,c:'#5A9ED4'},{l:'Appts',v:a.appts,c:'#7CBF7C'},{l:'Connections',v:a.connections,c:'#C8A96E'}].map(s=>(
                      <div key={s.l} style={{ textAlign:'center', background:'#0D0D0F', borderRadius:7, padding:'8px 0' }}>
                        <div style={{ fontWeight:800, fontSize:16, color:s.v>0?s.c:'#252528' }}>{s.v}</div>
                        <div className="mono" style={{ fontSize:9, color:'#444' }}>{s.l}</div>
                      </div>
                    ))}
                  </div>
                  {logs[`${a.id}_${reportDate}`]?.note && (
                    <div style={{ marginTop:10, fontSize:12, color:'#555', fontStyle:'italic', borderTop:'1px solid #141416', paddingTop:8 }}>"{logs[`${a.id}_${reportDate}`].note}"</div>
                  )}
                </div>
              ))}
            </div>
          );
        })()}

        {/* WEEKLY */}
        {tab==='weekly' && (() => {
          const dates = weekDates(reportDate);
          const ws = isoWeek(reportDate), we = addDays(ws,6);
          const totals = associates.map(a=>({...a,...sumFor(a.id,dates)}));
          const byDay  = dates.map(d=>({ d, label:new Date(d+'T00:00:00').toLocaleDateString('en-AU',{weekday:'short'}),
            total: associates.reduce((s,a)=>s+(Number(logs[`${a.id}_${d}`]?.calls)||0)+(Number(logs[`${a.id}_${d}`]?.appts)||0)+(Number(logs[`${a.id}_${d}`]?.connections)||0),0) }));
          const maxDay = Math.max(1,...byDay.map(d=>d.total));
          return (
            <div>
              <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:20 }}>
                <button onClick={()=>setReportDate(addDays(isoWeek(reportDate),-7))} style={navBtn}>←</button>
                <div style={{ flex:1, textAlign:'center' }}>
                  <div style={{ fontWeight:800, fontSize:14 }}>{fmtDay(ws)} – {fmtDay(we)}</div>
                  <div className="mono" style={{ fontSize:10, color:'#555' }}>Weekly Report</div>
                </div>
                <button onClick={()=>{ const nw=addDays(isoWeek(reportDate),7); if(nw<=todayStr()) setReportDate(nw); }}
                  style={{ ...navBtn, color:addDays(isoWeek(reportDate),7)>todayStr()?'#222':'#888' }}>→</button>
              </div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:10, marginBottom:20 }}>
                {[{l:'CALLS',v:totals.reduce((s,a)=>s+a.calls,0),c:'#5A9ED4'},{l:'APPTS',v:totals.reduce((s,a)=>s+a.appts,0),c:'#7CBF7C'},{l:'CONNECTIONS',v:totals.reduce((s,a)=>s+a.connections,0),c:'#C8A96E'}].map(t=>(
                  <div key={t.l} style={{ background:'#0F0F11', border:`1px solid ${t.c}22`, borderRadius:12, padding:'14px 8px', textAlign:'center' }}>
                    <div style={{ fontSize:26, fontWeight:800, color:t.c }}>{t.v}</div>
                    <div className="mono" style={{ fontSize:9, color:'#555', marginTop:2 }}>{t.l}</div>
                  </div>
                ))}
              </div>
              <div style={{ background:'#0F0F11', border:'1px solid #1A1A1C', borderRadius:12, padding:'16px', marginBottom:20 }}>
                <div className="mono" style={{ fontSize:10, color:'#444', marginBottom:14, letterSpacing:1 }}>DAILY BREAKDOWN</div>
                <div style={{ display:'flex', alignItems:'flex-end', gap:6, height:80 }}>
                  {byDay.map(day=>(
                    <div key={day.d} style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', gap:4 }}>
                      <div className="mono" style={{ fontSize:8, color:'#555' }}>{day.total||''}</div>
                      <div style={{ width:'100%', borderRadius:4, height:60, display:'flex', flexDirection:'column', justifyContent:'flex-end' }}>
                        <div style={{ width:'100%', background:`#C8A96E${day.total>0?'CC':'22'}`, height:Math.round(day.total/maxDay*60)+'px', borderRadius:4 }} />
                      </div>
                      <div className="mono" style={{ fontSize:8, color:day.d===todayStr()?'#C8A96E':'#444' }}>{day.label.slice(0,1)}</div>
                    </div>
                  ))}
                </div>
              </div>
              {totals.map(a=>{
                const t=targetsOf(a);
                return (
                  <div key={a.id} style={{ background:'#0F0F11', border:'1px solid #1A1A1C', borderRadius:12, padding:'14px 16px', marginBottom:8 }}>
                    <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:12 }}>
                      <div style={{ width:30, height:30, borderRadius:7, background:a.color+'22', border:`1.5px solid ${a.color}44`, display:'flex', alignItems:'center', justifyContent:'center', fontSize:11, fontWeight:800, color:a.color }}>{a.initials}</div>
                      <span style={{ fontWeight:700, fontSize:13 }}>{a.name}</span>
                      <span className="mono" style={{ fontSize:9, color:'#444', marginLeft:'auto' }}>Day {Math.max(1,daysBetween(a.start_date,todayStr())+1)}</span>
                    </div>
                    {[{l:'Calls',v:a.calls,t:t.calls,c:'#5A9ED4'},{l:'Appts',v:a.appts,t:t.appts,c:'#7CBF7C'},{l:'Connections',v:a.connections,t:t.connections,c:'#C8A96E'}].map(s=>(
                      <div key={s.l} style={{ marginBottom:8 }}>
                        <div style={{ display:'flex', justifyContent:'space-between', marginBottom:4 }}>
                          <span className="mono" style={{ fontSize:10, color:'#555' }}>{s.l}</span>
                          <span className="mono" style={{ fontSize:10, color:s.v>=s.t?s.c:'#666' }}>{s.v}/{s.t} · {Math.min(100,s.t>0?Math.round(s.v/s.t*100):0)}%</span>
                        </div>
                        <div style={{ background:'#141416', borderRadius:3, height:4, overflow:'hidden' }}>
                          <div style={{ height:'100%', background:s.v>=s.t?s.c:s.c+'88', width:Math.min(100,s.t>0?Math.round(s.v/s.t*100):0)+'%', transition:'width .4s' }} />
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          );
        })()}

        {/* MONTHLY */}
        {tab==='monthly' && (() => {
          const dates = monthDates(reportMonth);
          const [y,m] = reportMonth.split('-').map(Number);
          const monthName = new Date(y,m-1,1).toLocaleDateString('en-AU',{month:'long',year:'numeric'});
          const totals = associates.map(a=>({...a,...sumFor(a.id,dates)}));
          const medals = ['🥇','🥈','🥉'];
          const sorted = [...totals].sort((a,b)=>(b.calls+b.appts+b.connections)-(a.calls+a.appts+a.connections));
          const prevM = m===1?`${y-1}-12`:`${y}-${String(m-1).padStart(2,'0')}`;
          const prevDates = monthDates(prevM);
          const prevCalls = associates.reduce((s,a)=>s+sumFor(a.id,prevDates).calls,0);
          const teamCalls = totals.reduce((s,a)=>s+a.calls,0);
          const arrow = (c,p)=>c>p?'↑':c<p?'↓':'→';
          const arrowCol = (c,p)=>c>p?'#7CBF7C':c<p?'#C87B6E':'#888';
          return (
            <div>
              <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:20 }}>
                <button onClick={()=>{ const d=new Date(y,m-2,1); setReportMonth(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`); }} style={navBtn}>←</button>
                <div style={{ flex:1, textAlign:'center' }}>
                  <div style={{ fontWeight:800, fontSize:15 }}>{monthName}</div>
                  <div className="mono" style={{ fontSize:10, color:'#555' }}>Monthly Report</div>
                </div>
                <button onClick={()=>{ const d=new Date(y,m,1); const nm=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`; if(nm<=todayStr().slice(0,7)) setReportMonth(nm); }}
                  style={{ ...navBtn, color:`${y}-${String(m).padStart(2,'0')}`>=todayStr().slice(0,7)?'#222':'#888' }}>→</button>
              </div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:10, marginBottom:20 }}>
                {[{l:'CALLS',v:totals.reduce((s,a)=>s+a.calls,0),prev:prevCalls,c:'#5A9ED4'},{l:'APPTS',v:totals.reduce((s,a)=>s+a.appts,0),prev:0,c:'#7CBF7C'},{l:'CONNECTIONS',v:totals.reduce((s,a)=>s+a.connections,0),prev:0,c:'#C8A96E'}].map(t=>(
                  <div key={t.l} style={{ background:'#0F0F11', border:`1px solid ${t.c}22`, borderRadius:12, padding:'14px 8px', textAlign:'center' }}>
                    <div style={{ fontSize:26, fontWeight:800, color:t.c }}>{t.v}</div>
                    <div className="mono" style={{ fontSize:9, color:'#555', marginTop:2 }}>{t.l}</div>
                    {t.prev>0 && <div className="mono" style={{ fontSize:9, color:arrowCol(t.v,t.prev), marginTop:3 }}>{arrow(t.v,t.prev)} vs last month</div>}
                  </div>
                ))}
              </div>
              <div className="mono" style={{ fontSize:10, color:'#444', marginBottom:10, letterSpacing:1 }}>LEADERBOARD</div>
              {sorted.map((a,rank)=>{
                const total=a.calls+a.appts+a.connections;
                return (
                  <div key={a.id} style={{ background:'#0F0F11', border:'1px solid #1A1A1C', borderRadius:12, padding:'14px 16px', marginBottom:8,
                    borderLeftColor:rank===0?a.color+'80':'#1A1A1C', borderLeftWidth:rank===0?3:1 }}>
                    <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:10 }}>
                      <div style={{ fontSize:16 }}>{medals[rank]||''}</div>
                      <div style={{ width:30, height:30, borderRadius:7, background:a.color+'22', border:`1.5px solid ${a.color}44`, display:'flex', alignItems:'center', justifyContent:'center', fontSize:11, fontWeight:800, color:a.color }}>{a.initials}</div>
                      <div style={{ flex:1 }}>
                        <div style={{ fontWeight:700, fontSize:13 }}>{a.name}</div>
                        <div className="mono" style={{ fontSize:9, color:'#555' }}>{dates.length} days tracked</div>
                      </div>
                      <div style={{ fontWeight:800, fontSize:20, color:a.color }}>{total}</div>
                    </div>
                    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:6 }}>
                      {[{l:'Calls',v:a.calls,c:'#5A9ED4'},{l:'Appts',v:a.appts,c:'#7CBF7C'},{l:'Conns',v:a.connections,c:'#C8A96E'}].map(s=>(
                        <div key={s.l} style={{ textAlign:'center', background:'#0D0D0F', borderRadius:6, padding:'7px 0' }}>
                          <div style={{ fontWeight:800, fontSize:15, color:s.v>0?s.c:'#252528' }}>{s.v}</div>
                          <div className="mono" style={{ fontSize:9, color:'#444' }}>{s.l}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })()}
      </div>
    </div>
  );
}

// ── Add Modal ─────────────────────────────────────────────────────────────────
function AddModal({ onSave, onClose }) {
  const [form, setForm] = useState({ name:'', agent:'', startDate:todayStr(), color:ASSOC_COLORS[0], targets:{calls:40,appts:5,connections:10} });
  const set = (k,v) => setForm(f=>({...f,[k]:v}));
  const initials = form.name.trim().split(' ').map(w=>w[0]).join('').slice(0,2).toUpperCase();
  return (
    <div className="overlay" onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div className="sheet su">
        <div style={{ width:36, height:4, background:'#2A2A2C', borderRadius:2, margin:'0 auto 22px' }} />
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:22 }}>
          <span style={{ fontWeight:800, fontSize:18 }}>New Associate</span>
          <button onClick={onClose} style={{ background:'none', border:'none', color:'#555', cursor:'pointer', fontSize:22 }}>×</button>
        </div>
        <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
          <div><label style={{ fontSize:11, color:'#555', display:'block', marginBottom:5 }}>FULL NAME</label>
            <input placeholder="Alex Chen" value={form.name} onChange={e=>set('name',e.target.value)} /></div>
          <div><label style={{ fontSize:11, color:'#555', display:'block', marginBottom:5 }}>AGENT THEY SUPPORT</label>
            <input placeholder="Jordan Blake" value={form.agent} onChange={e=>set('agent',e.target.value)} /></div>
          <div><label style={{ fontSize:11, color:'#555', display:'block', marginBottom:5 }}>START DATE</label>
            <input type="date" value={form.startDate} onChange={e=>set('startDate',e.target.value)} /></div>
          <div>
            <label style={{ fontSize:11, color:'#555', display:'block', marginBottom:8 }}>COLOUR</label>
            <div style={{ display:'flex', gap:8 }}>
              {ASSOC_COLORS.map(c=>(
                <div key={c} onClick={()=>set('color',c)} style={{ width:30, height:30, borderRadius:7, background:c+'30', border:`2px solid ${form.color===c?c:'transparent'}`, cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', fontSize:9, fontWeight:800, color:c }}>{initials||'?'}</div>
              ))}
            </div>
          </div>
          <div style={{ background:'#111316', border:'1px solid #1E1E22', borderRadius:10, padding:'14px 16px' }}>
            <div className="mono" style={{ fontSize:10, color:'#444', marginBottom:12, letterSpacing:1 }}>WEEKLY TARGETS</div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:10 }}>
              {[{k:'calls',l:'📞 Calls'},{k:'appts',l:'📅 Appts'},{k:'connections',l:'🤝 Connections'}].map(f=>(
                <div key={f.k}>
                  <label style={{ fontSize:10, color:'#555', display:'block', marginBottom:4 }}>{f.l}</label>
                  <input type="number" min="0" value={form.targets[f.k]} onChange={e=>set('targets',{...form.targets,[f.k]:Number(e.target.value)})} style={{ textAlign:'center', fontWeight:700, fontSize:15 }} />
                </div>
              ))}
            </div>
          </div>
          <button onClick={() => form.name && form.agent && onSave(form)}
            style={{ background:'#C8A96E', color:'#0B0B0D', border:'none', padding:'14px', borderRadius:10, fontWeight:800, fontSize:15, cursor:'pointer', marginTop:4 }}>
            Add Associate
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Edit Modal ────────────────────────────────────────────────────────────────
function EditModal({ associate, onSave, onDelete, onClose }) {
  const [form, setForm] = useState({ name:associate.name, agent:associate.agent, startDate:associate.start_date, color:associate.color, targets:associate.targets||DEFAULT_TARGETS });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = (k,v) => setForm(f=>({...f,[k]:v}));
  const initials = form.name.trim().split(' ').map(w=>w[0]).join('').slice(0,2).toUpperCase() || associate.initials;
  return (
    <div className="overlay" onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div className="sheet su">
        <div style={{ width:36, height:4, background:'#2A2A2C', borderRadius:2, margin:'0 auto 22px' }} />
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:22 }}>
          <span style={{ fontWeight:800, fontSize:18 }}>Edit Associate</span>
          <button onClick={onClose} style={{ background:'none', border:'none', color:'#555', cursor:'pointer', fontSize:22 }}>×</button>
        </div>
        <div style={{ display:'flex', justifyContent:'center', marginBottom:20 }}>
          <div style={{ width:60, height:60, borderRadius:14, background:form.color+'22', border:`2px solid ${form.color}55`, display:'flex', alignItems:'center', justifyContent:'center', fontSize:18, fontWeight:800, color:form.color }}>{initials}</div>
        </div>
        <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
          <div><label style={{ fontSize:11, color:'#555', display:'block', marginBottom:5 }}>FULL NAME</label>
            <input value={form.name} onChange={e=>set('name',e.target.value)} /></div>
          <div><label style={{ fontSize:11, color:'#555', display:'block', marginBottom:5 }}>AGENT THEY SUPPORT</label>
            <input value={form.agent} onChange={e=>set('agent',e.target.value)} /></div>
          <div><label style={{ fontSize:11, color:'#555', display:'block', marginBottom:5 }}>START DATE</label>
            <input type="date" value={form.startDate} onChange={e=>set('startDate',e.target.value)} /></div>
          <div>
            <label style={{ fontSize:11, color:'#555', display:'block', marginBottom:8 }}>COLOUR</label>
            <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
              {ASSOC_COLORS.map(c=>(
                <div key={c} onClick={()=>set('color',c)} style={{ width:30, height:30, borderRadius:7, background:c+'30', border:`2px solid ${form.color===c?c:'transparent'}`, cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', fontSize:9, fontWeight:800, color:c }}>{initials}</div>
              ))}
            </div>
          </div>
          <div style={{ background:'#111316', border:'1px solid #1E1E22', borderRadius:10, padding:'14px 16px' }}>
            <div className="mono" style={{ fontSize:10, color:'#444', marginBottom:12, letterSpacing:1 }}>WEEKLY TARGETS</div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:10 }}>
              {[{k:'calls',l:'📞 Calls'},{k:'appts',l:'📅 Appts'},{k:'connections',l:'🤝 Connections'}].map(f=>(
                <div key={f.k}>
                  <label style={{ fontSize:10, color:'#555', display:'block', marginBottom:4 }}>{f.l}</label>
                  <input type="number" min="0" value={form.targets[f.k]} onChange={e=>set('targets',{...form.targets,[f.k]:Number(e.target.value)})} style={{ textAlign:'center', fontWeight:700, fontSize:15 }} />
                </div>
              ))}
            </div>
          </div>
          <button onClick={() => form.name && form.agent && onSave({ ...associate, ...form, start_date:form.startDate })}
            style={{ background:'#C8A96E', color:'#0B0B0D', border:'none', padding:'14px', borderRadius:10, fontWeight:800, fontSize:15, cursor:'pointer', marginTop:4 }}>
            Save Changes
          </button>
          {!confirmDelete
            ? <button onClick={()=>setConfirmDelete(true)} style={{ background:'none', border:'1px solid #2A1A1A', color:'#884444', padding:'11px', borderRadius:10, fontWeight:600, fontSize:13, cursor:'pointer' }}>Remove Associate</button>
            : <div style={{ background:'#140A0A', border:'1px solid #3A1A1A', borderRadius:10, padding:'14px', textAlign:'center' }}>
                <div style={{ fontSize:13, color:'#CC6666', marginBottom:12 }}>Remove {associate.name}? This cannot be undone.</div>
                <div style={{ display:'flex', gap:10 }}>
                  <button onClick={()=>setConfirmDelete(false)} style={{ flex:1, background:'#141416', border:'1px solid #222', color:'#888', padding:'10px', borderRadius:8, cursor:'pointer' }}>Cancel</button>
                  <button onClick={()=>onDelete(associate.id)} style={{ flex:1, background:'#3A1A1A', border:'1px solid #884444', color:'#CC6666', padding:'10px', borderRadius:8, fontWeight:700, cursor:'pointer' }}>Yes, Remove</button>
                </div>
              </div>
          }
        </div>
      </div>
    </div>
  );
}
