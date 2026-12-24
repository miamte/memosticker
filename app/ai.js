// 데이링크 AI 정리 — 사용자가 고른 AI(내 키)로 공지·메모를 일정/할 일/메모로 나눔. 한 줄 입력 보조와 메모 번역도.
// PC(main.js)와 폰(WebView) 양쪽에서 씀. HTTP 요청 자체는 부르는 쪽이 보냄 (키는 기기 밖으로 우리 서버를 거치지 않음).
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.AI = f(); })(this, function () {
  const TYPES = ['수업', '시험', '과제', '촬영', '업로드', '합주', '공연', '약속', '개인', '기타'];
  const PROVIDERS = {
    gemini: { name: 'Google Gemini', model: 'gemini-flash-latest', keyUrl: 'https://aistudio.google.com/app/apikey', hint: 'AIza…', free: '무료 사용량 있음' },
    claude: { name: 'Anthropic Claude', model: 'claude-haiku-5-5', keyUrl: 'https://console.anthropic.com/settings/keys', hint: 'sk-ant-…', free: '유료' },
    openai: { name: 'OpenAI GPT', model: 'gpt-6-luna', keyUrl: 'https://platform.openai.com/api-keys', hint: 'sk-…', free: '유료' },
    groq: { name: 'Groq', model: 'openai/gpt-oss-120b', keyUrl: 'https://console.groq.com/keys', hint: 'gsk_…', free: '무료 사용량 있음' }
  };
  const HOSTS = ['generativelanguage.googleapis.com', 'api.anthropic.com', 'api.openai.com', 'api.groq.com'];
  const DOW = ['일', '월', '화', '수', '목', '금', '토'];
  const pad = n => String(n).padStart(2, '0');
  const dkey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  function prompt(text, now) {
    now = now || new Date();
    return `너는 한국 대학생의 일정 비서야. 아래 글(카톡 공지, 강의 공지, 메모 등)을 읽고 일정·할 일·메모로 나눠.
오늘은 ${dkey(now)} (${DOW[now.getDay()]}요일)이야. "내일", "다음주 금요일", "12/20" 같은 표현은 오늘 기준으로 실제 날짜(YYYY-MM-DD)로 바꿔.

규칙:
- event: 특정 날짜(와 시간)에 일어나는 일. 시험, 수업, 약속, 공연, 마감일 등.
- todo: 해야 할 일. 마감 날짜가 있으면 date에 마감일을 넣어.
- memo: 날짜 없는 참고 정보 (준비물, 장소, 링크, 연락처 등).
- type은 다음 중 하나: ${TYPES.join(', ')}. 애매하면 "기타".
- time/endTime은 24시간 "HH:MM". 없으면 "". 기간이면 date~end.
- title은 짧고 분명하게(30자 이내). 세부 내용은 note에.
- 같은 내용을 중복해서 만들지 마. 글에 없는 내용은 지어내지 마.

JSON만 출력해. 다른 말은 쓰지 마. 형식:
{"items":[{"kind":"event|todo|memo","title":"","date":"YYYY-MM-DD 또는 ''","end":"","time":"","endTime":"","type":"","note":""}]}

글:
"""
${String(text).slice(0, 6000)}
"""`;
  }

  // 한 줄 입력이 규칙으로 애매할 때: 일정 하나만 읽기
  function prompt1(text, now) {
    now = now || new Date();
    return `한 줄로 쓴 일정을 읽어서 JSON 하나로 바꿔. 사투리, 줄임말, 구어체, 오타, 영어도 있을 수 있어.
오늘은 ${dkey(now)} (${DOW[now.getDay()]}요일), 지금 시각은 ${pad(now.getHours())}:${pad(now.getMinutes())}이야.
- date: 실제 날짜 YYYY-MM-DD. 날짜 말이 없으면 "".
- end: 여러 날이면 끝 날짜, 아니면 "".
- time/endTime: 24시간 "HH:MM". 시간 말이 없으면 "". 오전/오후 말이 없으면 상식대로 (예: "3시 회의"는 15:00, "새벽 5시"는 05:00, "밤 12시 마감"은 23:59).
- title: 날짜·시간 말을 뺀 일정 이름. 짧게. 글에 없는 말은 지어내지 마.
- type: ${TYPES.join(', ')} 중 하나, 애매하면 "".
- 일정이 여러 개면 가장 앞의 것 하나만.
JSON만 출력해. 형식: {"title":"","date":"","end":"","time":"","endTime":"","type":""}

글: ${String(text).slice(0, 300)}`;
  }
  function item1(raw) {
    let s = String(raw || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
    const a = s.indexOf('{'), b = s.lastIndexOf('}'); if (a >= 0 && b > a) s = s.slice(a, b + 1);
    let x; try { x = JSON.parse(s); } catch (e) { throw new Error('AI가 이해할 수 없는 답을 줬어요.'); }
    if (Array.isArray(x.items)) x = x.items[0] || {};
    const date = isD(x.date) ? x.date : '';
    return { title: String(x.title || '').trim().slice(0, 120), date, end: date && isD(x.end) && x.end > date ? x.end : '', time: isT(x.time) ? x.time : '', endTime: isT(x.endTime) ? x.endTime : '', type: TYPES.includes(x.type) ? x.type : '' };
  }
  // 메모 번역
  const LANGS = { ko: '한국어', en: 'English', ja: '日本語', 'zh-CN': '简体中文', es: 'Español', fr: 'Français', de: 'Deutsch', vi: 'Tiếng Việt' };
  function promptTr(text, to) {
    return `Translate the text below into ${LANGS[to] || to}. Keep line breaks, lists, emoji, links, numbers and names as they are. If it is already in that language, return it unchanged. Output only the translation, nothing else.

<text>
${String(text).slice(0, 8000)}
</text>`;
  }
  const plain = raw => String(raw || '').trim().replace(/^```[a-z]*\s*/i, '').replace(/```\s*$/, '').replace(/^<text>\s*|\s*<\/text>$/g, '').trim();

  // 요청 만들기: { url, headers, body(문자열) }. opt.prompt 로 다른 질문, opt.json=false 면 글로 받음
  function request(provider, key, model, text, now, opt) {
    const P = PROVIDERS[provider]; if (!P) throw new Error('AI를 골라 주세요');
    opt = opt || {};
    const m = (model || '').trim() || P.model, p = opt.prompt || prompt(text, now), js = opt.json !== false;
    if (provider === 'gemini') return { url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: p }] }], generationConfig: js ? { temperature: 0.2, responseMimeType: 'application/json' } : { temperature: 0.2 } }) };
    if (provider === 'claude') return { url: 'https://api.anthropic.com/v1/messages', headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: m, max_tokens: js ? 2000 : 4000, temperature: 0.2, messages: [{ role: 'user', content: p }] }) };
    const url = provider === 'groq' ? 'https://api.groq.com/openai/v1/chat/completions' : 'https://api.openai.com/v1/chat/completions';
    const msg = [{ role: 'user', content: p }];
    return { url, headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify(js ? { model: m, messages: msg, response_format: { type: 'json_object' } } : { model: m, messages: msg }) };
  }

  // 응답 본문(JSON) → 글자
  function textOf(provider, j) {
    if (provider === 'gemini') return ((((j.candidates || [])[0] || {}).content || {}).parts || []).map(x => x.text || '').join('');
    if (provider === 'claude') return (j.content || []).filter(x => x.type === 'text').map(x => x.text).join('');
    return (((j.choices || [])[0] || {}).message || {}).content || '';
  }
  function errorOf(status, j) {
    const msg = (j && ((j.error && (j.error.message || j.error)) || j.message)) || '';
    if (status === 401 || status === 403 || /api key|apikey|invalid.*key|unauthorized/i.test(msg)) return 'AI 키가 맞지 않아요. 설정에서 키를 다시 확인해 주세요.';
    if (status === 429) return 'AI 사용량 한도에 걸렸어요. 잠시 뒤 다시 시도해 주세요.';
    if (status === 404) return '모델 이름을 찾지 못했어요. 설정에서 모델 칸을 비워 두면 기본값을 써요.';
    if (status === 0) return '인터넷 연결을 확인해 주세요.';
    return 'AI 응답 오류 (' + status + ') ' + String(msg).slice(0, 120);
  }

  const isD = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
  const isT = s => /^\d{2}:\d{2}$/.test(s || '');
  // 글자 → 정리된 항목들
  function items(raw) {
    let s = String(raw || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
    const a = s.indexOf('{'), b = s.lastIndexOf('}'); if (a >= 0 && b > a) s = s.slice(a, b + 1);
    let j; try { j = JSON.parse(s); } catch (e) { throw new Error('AI가 이해할 수 없는 답을 줬어요. 다시 시도해 주세요.'); }
    const list = Array.isArray(j) ? j : (j.items || []);
    return list.map(x => {
      const kind = ['event', 'todo', 'memo'].includes(x.kind) ? x.kind : 'memo';
      const it = { kind, title: String(x.title || '').trim().slice(0, 120), note: String(x.note || '').trim().slice(0, 1000),
        date: isD(x.date) ? x.date : '', end: isD(x.end) && isD(x.date) && x.end > x.date ? x.end : '',
        time: isT(x.time) ? x.time : '', endTime: isT(x.endTime) ? x.endTime : '', type: TYPES.includes(x.type) ? x.type : '' };
      if (it.kind === 'event' && !it.date) it.kind = 'todo';
      return it;
    }).filter(x => x.title);
  }
  return { PROVIDERS, HOSTS, TYPES, LANGS, prompt, prompt1, promptTr, request, textOf, errorOf, items, item1, plain };
});
