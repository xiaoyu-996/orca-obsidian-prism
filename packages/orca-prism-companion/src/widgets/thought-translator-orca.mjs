// Widget 1 — 0ms NativeChat Streaming Thought & 10-Locale Tool-Verb Translator for Orca
// L1 Memory + L2 localStorage content-hash fast cache applied synchronously in MutationObserver microtask
// before paint, preserving inline code spans and file:line paths, routing RPCs via CDP Runtime.addBinding.
// Strictly ZERO DOM node insertion inside React's #root tree (attribute/CSS ::after + reversible text updates).

export const SUPPORTED_THOUGHT_LANGS = Object.freeze([
  'zh-CN', 'zh-TW', 'ja', 'ko', 'en', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'
]);

// Longest-first phrases & all 24 standalone vendor tool-step verbs + Orca live turn status phrases across 10 target locales
// Columns: [0:en, 1:zh-CN, 2:zh-TW, 3:ja, 4:ko, 5:es, 6:fr, 7:de, 8:tr, 9:vi, 10:pt-BR]
const RAW_TOOL_VERB_ENTRIES = [
  ['Tried to search the web', '尝试联网搜索', '嘗試聯網搜尋', 'Web検索失敗', '웹 검색 시도 실패', 'Intento de búsqueda web', 'Tentative recherche web', 'Websuche fehlgeschlagen', 'Web araması denendi', 'Đã thử tìm trên web', 'Tentativa de busca na web'],
  ['Compacting context…', '正在压缩上下文…', '正在壓縮上下文…', 'コンテキスト圧縮中…', '컨텍스트 압축 중…', 'Compactando contexto…', 'Compactage du contexte…', 'Kontext wird komprimiert…', 'Bağlam sıkıştırılıyor…', 'Đang nén ngữ cảnh…', 'Compactando contexto…'],
  ['Compacting context', '正在压缩上下文', '正在壓縮上下文', 'コンテキスト圧縮中', '컨텍스트 압축 중', 'Compactando contexto', 'Compactage du contexte', 'Kontext wird komprimiert', 'Bağlam sıkıştırılıyor', 'Đang nén ngữ cảnh', 'Compactando contexto'],
  ['Searching the web', '正在联网搜索', '正在聯網搜尋', 'Webを検索中', '웹 검색 중', 'Buscando en la web', 'Recherche web', 'Durchsucht das Web', 'Web\'de aranıyor', 'Đang tìm trên web', 'Pesquisando na web'],
  ['Searched the web', '已联网搜索', '已聯網搜尋', 'Webを検索済み', '웹 검색 완료', 'Buscado en la web', 'Recherché sur le web', 'Web durchsucht', 'Web\'de arandı', 'Đã tìm trên web', 'Pesquisado na web'],
  ['Updating the plan', '正在更新计划', '正在更新計畫', '計画を更新中', '계획 업데이트 중', 'Actualizando plan', 'Mise à jour du plan', 'Plan wird aktualisiert', 'Plan güncelleniyor', 'Đang cập nhật kế hoạch', 'Atualizando o plano'],
  ['Updated the plan', '已更新计划', '已更新計畫', '計画を更新済み', '계획 업데이트 완료', 'Plan actualizado', 'Plan mis à jour', 'Plan aktualisiert', 'Plan güncellendi', 'Đã cập nhật kế hoạch', 'Plano atualizado'],
  ['Tried to search', '尝试搜索', '嘗試搜尋', '検索に失敗', '검색 실패', 'Intento de búsqueda', 'Échec recherche', 'Suche fehlgeschlagen', 'Arama denendi', 'Đã thử tìm kiếm', 'Tentativa de pesquisa'],
  ['Tried to fetch', '尝试获取', '嘗試取得', '取得に失敗', '가져오기 실패', 'Intento de obtención', 'Échec récupération', 'Abruf fehlgeschlagen', 'Getirme denendi', 'Đã thử tải', 'Tentativa de obtenção'],
  ['Tried to read', '尝试读取', '嘗試讀取', '読込に失敗', '읽기 실패', 'Intento de lectura', 'Échec lecture', 'Lesen fehlgeschlagen', 'Okuma denendi', 'Đã thử đọc', 'Tentativa de leitura'],
  ['Tried to edit', '尝试编辑', '嘗試編輯', '編集に失敗', '편집 실패', 'Intento de edición', 'Échec édition', 'Bearbeiten fehlgeschlagen', 'Düzenleme denendi', 'Đã thử chỉnh sửa', 'Tentativa de edição'],
  ['Tried to list', '尝试列出', '嘗試列出', '一覧取得に失敗', '목록 조회 실패', 'Intento de listado', 'Échec listage', 'Auflisten fehlgeschlagen', 'Listeleme denendi', 'Đã thử liệt kê', 'Tentativa de listagem'],
  ['Orchestrating', '正在编排调度', '正在編排調度', 'オーケストレーション中', '오케스트레이션 중', 'Orquestando', 'Orchestration en cours', 'Orchestriert', 'Orkestre ediliyor', 'Đang điều phối', 'Orquestrando'],
  ['Orchestration', '编排调度', '編排調度', 'オーケストレーション', '오케스트레이션', 'Orquestación', 'Orchestration', 'Orchestrierung', 'Orkestrasyon', 'Điều phối', 'Orquestração'],
  ['Waiting for', '正在等待', '正在等待', '待機中', '대기 중', 'Esperando a', 'En attente de', 'Wartet auf', 'Bekleniyor', 'Đang chờ', 'Aguardando'],
  ['Sending to', '正在发送给', '正在傳送給', '送信中', '전송 중', 'Enviando a', 'Envoi vers', 'Sendet an', 'Gönderiliyor', 'Đang gửi tới', 'Enviando para'],
  ['Inspecting', '正在检查', '正在檢視', '検査中', '검사 중', 'Inspeccionando', 'Inspection', 'Inspiziert', 'İnceleniyor', 'Đang kiểm tra', 'Inspecionando'],
  ['Scheduling', '正在调度', '正在排程', 'スケジュール中', '예약 중', 'Programando', 'Planification', 'Plant', 'Planlanıyor', 'Đang lập lịch', 'Agendando'],
  ['Stopping…', '正在停止…', '正在停止…', '停止中…', '중지 중…', 'Deteniendo…', 'Arrêt en cours…', 'Wird gestoppt…', 'Durduruluyor…', 'Đang dừng…', 'Parando…'],
  ['Searching', '正在搜索', '正在搜尋', '検索中', '검색 중', 'Buscando', 'Recherche', 'Sucht', 'Aranıyor', 'Đang tìm kiếm', 'Pesquisando'],
  ['Scheduled', '已调度', '已排程', 'スケジュール済み', '예약됨', 'Programado', 'Planifié', 'Geplant', 'Planlandı', 'Đã lập lịch', 'Agendado'],
  ['Cancelled', '已取消', '已取消', 'キャンセル済', '취소됨', 'Cancelado', 'Annulé', 'Abgebrochen', 'İptal edildi', 'Đã hủy', 'Cancelado'],
  ['Working…', '处理中…', '處理中…', '処理中…', '작업 중…', 'Trabajando…', 'Traitement…', 'Arbeitet…', 'Çalışıyor…', 'Đang xử lý…', 'Trabalhando…'],
  ['Thinking', '思考中', '思考中', '思考中', '생각 중', 'Pensando', 'Réflexion', 'Denkt nach', 'Düşünüyor', 'Đang suy nghĩ', 'Pensando'],
  ['Stopping', '正在停止', '正在停止', '停止中', '중지 중', 'Deteniendo', 'Arrêt en cours', 'Wird gestoppt', 'Durduruluyor', 'Đang dừng', 'Parando'],
  ['Checking', '正在核对', '正在檢查', '確認中', '확인 중', 'Verificando', 'Vérification', 'Prüft', 'Kontrol ediliyor', 'Đang kiểm tra', 'Verificando'],
  ['Subagent', '子代理', '子代理', 'サブエージェント', '서브에이전트', 'Subagente', 'Sous-agent', 'Unteragent', 'Alt ajan', 'Tác nhân phụ', 'Subagente'],
  ['Spawning', '正在派生', '正在派生', '生成中', '생성 중', 'Iniciando', 'Lancement', 'Wird gestartet', 'Başlatılıyor', 'Đang khởi chạy', 'Iniciando'],
  ['Searched', '已搜索', '已搜尋', '検索済み', '검색함', 'Buscado', 'Recherché', 'Gesucht', 'Arandı', 'Đã tìm kiếm', 'Pesquisado'],
  ['Fetching', '正在获取', '正在取得', '取得中', '가져오는 중', 'Obteniendo', 'Récupération', 'Ruft ab', 'Alınıyor', 'Đang tải', 'Obtendo'],
  ['Analyzed', '已分析', '已分析', '分析済み', '분석함', 'Analizado', 'Analysé', 'Analysiert', 'İncelendi', 'Đã phân tích', 'Analisado'],
  ['Explored', '已探索', '已探索', '探索済み', '탐색함', 'Explorado', 'Exploré', 'Erkundet', 'Keşfedildi', 'Đã khám phá', 'Explorado'],
  ['Executed', '已执行', '已執行', '実行済み', '실행함', 'Ejecutado', 'Exécuté', 'Ausgeführt', 'Çalıştırıldı', 'Đã thực thi', 'Executado'],
  ['Canceled', '已取消', '已取消', 'キャンセル済', '취소됨', 'Cancelado', 'Annulé', 'Abgebrochen', 'İptal edildi', 'Đã hủy', 'Cancelado'],
  ['Working', '处理中', '處理中', '処理中', '작업 중', 'Trabajando', 'Traitement', 'Arbeitet', 'Çalışıyor', 'Đang xử lý', 'Trabalhando'],
  ['Testing', '正在测试', '正在測試', 'テスト中', '테스트 중', 'Probando', 'Test en cours', 'Testet', 'Test ediliyor', 'Đang kiểm thử', 'Testando'],
  ['Reading', '正在读取', '正在讀取', '読込中', '읽는 중', 'Leyendo', 'Lecture', 'Liest', 'Okunuyor', 'Đang đọc', 'Lendo'],
  ['Editing', '正在编辑', '正在編輯', '編集中', '편집 중', 'Editando', 'Modification', 'Bearbeitet', 'Düzenleniyor', 'Đang chỉnh sửa', 'Editando'],
  ['Writing', '正在写入', '正在寫入', '書込中', '작성 중', 'Escribiendo', 'Écriture', 'Schreibt', 'Yazılıyor', 'Đang ghi', 'Escrevendo'],
  ['Running', '正在运行', '執行中', '実行中', '실행 중', 'Ejecutando', 'Exécution', 'Läuft', 'Çalışıyor', 'Đang chạy', 'Executando'],
  ['Listing', '正在列出', '正在列出', '一覧取得中', '목록 조회 중', 'Listando', 'Listage', 'Listet auf', 'Listeleniyor', 'Đang liệt kê', 'Listando'],
  ['Waiting', '等待中', '等待中', '待機中', '대기 중', 'Esperando', 'En attente', 'Wartet', 'Bekleniyor', 'Đang chờ', 'Aguardando'],
  ['Spawned', '已派生', '已派生', '生成済み', '생성됨', 'Iniciado', 'Lancé', 'Gestartet', 'Başlatıldı', 'Đã khởi chạy', 'Iniciado'],
  ['Created', '已创建', '已建立', '作成済み', '생성함', 'Creado', 'Créé', 'Erstellt', 'Oluşturuldu', 'Đã tạo', 'Criado'],
  ['Updated', '已更新', '已更新', '更新済み', '업데이트함', 'Actualizado', 'Mis à jour', 'Aktualisiert', 'Güncellendi', 'Đã cập nhật', 'Atualizado'],
  ['Deleted', '已删除', '已刪除', '削除済み', '삭제함', 'Eliminado', 'Supprimé', 'Gelöscht', 'Silindi', 'Đã xóa', 'Excluído'],
  ['Renamed', '已重命名', '已重新命名', '名前変更済み', '이름 변경됨', 'Renombrado', 'Renommé', 'Umbenannt', 'Yeniden adlandırıldı', 'Đã đổi tên', 'Renomeado'],
  ['Checked', '已检查', '已檢查', '確認済み', '확인함', 'Verificado', 'Vérifié', 'Geprüft', 'Kontrol edildi', 'Đã kiểm tra', 'Verificado'],
  ['Fetched', '已获取', '已取得', '取得済み', '가져옴', 'Obtenido', 'Récupéré', 'Abgerufen', 'Alındı', 'Đã tải', 'Obtido'],
  ['Stopped', '已停止', '已停止', '停止済み', '중지됨', 'Detenido', 'Arrêté', 'Gestoppt', 'Durduruldu', 'Đã dừng', 'Parado'],
  ['Asking', '正在询问', '正在詢問', '質問中', '질문 중', 'Preguntando', 'Demande', 'Fragt', 'Soruluyor', 'Đang hỏi', 'Perguntando'],
  ['Edited', '已编辑', '已編輯', '編集済み', '편집함', 'Editado', 'Modifié', 'Bearbeitet', 'Düzenlendi', 'Đã chỉnh sửa', 'Editado'],
  ['Listed', '已列出', '已列出', '一覧取得', '목록 조회', 'Listado', 'Listé', 'Aufgelistet', 'Listelendi', 'Đã liệt kê', 'Listado'],
  ['Viewed', '已查看', '已檢視', '閲覧済み', '조회함', 'Visto', 'Consulté', 'Angesehen', 'Görüntülendi', 'Đã xem', 'Visualizado'],
  ['Killed', '已终止', '已終止', '終了済み', '종료함', 'Detenido', 'Arrêté', 'Beendet', 'Sonlandırıldı', 'Đã dừng', 'Encerrado'],
  ['Posted', '已发布', '已發佈', '投稿済み', '게시함', 'Publicado', 'Publié', 'Gepostet', 'Gönderildi', 'Đã đăng', 'Publicado'],
  ['Search', '搜索', '搜尋', '検索', '검색', 'Buscar', 'Rechercher', 'Suchen', 'Ara', 'Tìm kiếm', 'Pesquisar'],
  ['Added', '已新增', '已新增', '追加済み', '추가함', 'Añadido', 'Ajouté', 'Hinzugefügt', 'Eklendi', 'Đã thêm', 'Adicionado'],
  ['Wrote', '已写入', '已寫入', '書込済み', '작성됨', 'Escrito', 'Écrit', 'Geschrieben', 'Yazıldı', 'Đã ghi', 'Gravado'],
  ['Write', '写入', '寫入', '書込', '쓰기', 'Escribir', 'Écrire', 'Schreiben', 'Yaz', 'Ghi', 'Escrever'],
  ['Fetch', '获取', '取得', '取得', '가져오기', 'Obtener', 'Récupérer', 'Abrufen', 'Getir', 'Tải', 'Obter'],
  ['Read', '已读取', '已讀取', '読込済み', '읽음', 'Leído', 'Lu', 'Gelesen', 'Okundu', 'Đã đọc', 'Lido'],
  ['Edit', '编辑', '編輯', '編集', '편집', 'Editar', 'Modifier', 'Bearbeiten', 'Düzenle', 'Chỉnh sửa', 'Editar'],
  ['Bash', '终端执行', '終端執行', 'シェル実行', '터미널 실행', 'Terminal', 'Shell', 'Terminal', 'Terminal', 'Thiết bị đầu cuối', 'Terminal'],
  ['Grep', '正则检索', '正則檢索', 'Grep検索', '패턴 검색', 'Buscar patrón', 'Recherche motif', 'Mustersuche', 'Desen arama', 'Tìm mẫu', 'Busca padrão'],
  ['Glob', '路径匹配', '路徑比對', 'ファイル探索', '경로 탐색', 'Buscar archivos', 'Motif fichiers', 'Dateisuche', 'Dosya arama', 'Tìm tệp', 'Busca arquivos'],
  ['Task', '子任务', '子任務', 'タスク', '작업', 'Tarea', 'Tâche', 'Aufgabe', 'Görev', 'Tác vụ', 'Tarefa'],
  ['Wait', '等待', '等待', '待機', '대기', 'Esperar', 'Attendre', 'Warten', 'Bekle', 'Chờ', 'Aguardar'],
  ['List', '列出', '列出', '一覧', '목록', 'Listar', 'Lister', 'Auflisten', 'Listele', 'Liệt kê', 'Listar'],
  ['Ran', '已运行', '已執行', '実行済み', '실행함', 'Ejecutado', 'Exécuté', 'Ausgeführt', 'Çalıştırıldı', 'Đã chạy', 'Executado'],
  ['Run', '运行', '執行', '実行', '실행', 'Ejecutar', 'Exécuter', 'Ausführen', 'Çalıştır', 'Chạy', 'Executar'],
  ['Ask', '询问', '詢問', '質問', '질문', 'Preguntar', 'Demander', 'Fragen', 'Sor', 'Hỏi', 'Perguntar']
];

const LANG_COL_INDEX = Object.freeze({
  'zh-CN': 1,
  'zh-TW': 2,
  ja: 3,
  ko: 4,
  es: 5,
  fr: 6,
  de: 7,
  tr: 8,
  vi: 9,
  'pt-BR': 10
});

export const ORCA_TOOL_VERBS = Object.freeze(
  Object.fromEntries(
    Object.entries(LANG_COL_INDEX).map(([lang, col]) => [
      lang,
      Object.freeze(Object.fromEntries(RAW_TOOL_VERB_ENTRIES.map((row) => [row[0].toLowerCase(), row[col]])))
    ])
  )
);

const SORTED_VERB_KEYS = Object.freeze(
  RAW_TOOL_VERB_ENTRIES.map((r) => r[0].toLowerCase()).sort((a, b) => b.length - a.length)
);

export function normalizeTargetLang(raw) {
  const s = String(raw || '').trim().toLowerCase().replace(/_/g, '-');
  if (!s) return 'zh-CN';
  if (s === 'zh-tw' || s === 'zh-hk' || s === 'zh-mo' || s.startsWith('zh-hant')) return 'zh-TW';
  if (s === 'zh-cn' || s === 'zh' || s === 'yue' || s === 'zh-yue' || s.startsWith('zh-hans')) return 'zh-CN';
  if (s === 'ja' || s.startsWith('ja-')) return 'ja';
  if (s === 'ko' || s.startsWith('ko-')) return 'ko';
  if (s === 'es' || s.startsWith('es-')) return 'es';
  if (s === 'fr' || s.startsWith('fr-')) return 'fr';
  if (s === 'de' || s.startsWith('de-')) return 'de';
  if (s === 'tr' || s.startsWith('tr-') || s === 'turkish' || s === 'türkçe' || s === 'turkce') return 'tr';
  if (s === 'vi' || s.startsWith('vi-') || s === 'vietnamese') return 'vi';
  if (s === 'pt' || s.startsWith('pt-') || s === 'portuguese') return 'pt-BR';
  if (s === 'en' || s.startsWith('en-')) return 'en';
  return 'zh-CN';
}

export function translateToolVerb(rawText, targetLang = 'zh-CN') {
  if (typeof rawText !== 'string') return null;
  const lang = normalizeTargetLang(targetLang);
  if (lang === 'en') return null;
  const dict = ORCA_TOOL_VERBS[lang];
  if (!dict) return null;

  const leadingWs = rawText.match(/^\s*/)[0];
  const trailingWs = rawText.match(/\s*$/)[0];
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase();
  if (Object.hasOwn(dict, lower)) return `${leadingWs}${dict[lower]}${trailingWs}`;

  for (let i = 0; i < SORTED_VERB_KEYS.length; i++) {
    const key = SORTED_VERB_KEYS[i];
    if (!lower.startsWith(key)) continue;
    const nextCh = trimmed[key.length];
    if (nextCh === undefined || nextCh === ' ' || nextCh === ':' || nextCh === '…' || nextCh === '.') {
      return `${leadingWs}${dict[key]}${trimmed.slice(key.length)}${trailingWs}`;
    }
  }
  return null;
}

const PROTECT_PATTERN = new RegExp(
  [
    '```[\\s\\S]*?```',
    '`[^`\\n]+`',
    '(?:https?|file|orca)://[^\\s)\'"<>]+',
    '(?:[A-Za-z]:\\\\|\\.{0,2}/)?(?:[\\w.@+-]+[/\\\\])+[\\w.@+-]+(?::\\d+(?:[:-]\\d+)?)?',
    '\\b[\\w.-]+\\.(?:[cm]?[jt]sx?|json|md|css|html|py|rs|go|sh|yaml|yml|toml|sql|swift|cs)(?::\\d+(?:[:-]\\d+)?)?\\b',
    '(?:^|\\s)(?:--[a-z0-9-]+|/[a-z][a-z0-9_-]{1,24})(?=$|\\s|[.,;:])'
  ].join('|'),
  'g'
);

export function protectCodeAndPaths(input) {
  const text = String(input ?? '');
  const tokens = [];
  PROTECT_PATTERN.lastIndex = 0;
  const masked = text.replace(PROTECT_PATTERN, (match) => {
    const lead = /^\s+/.exec(match)?.[0] || '';
    const core = lead ? match.slice(lead.length) : match;
    const idx = tokens.push(core) - 1;
    return `${lead}__OP_TOK_${idx}__`;
  });
  return { masked, tokens };
}

export function restoreCodeAndPaths(maskedText, tokens) {
  const src = String(maskedText ?? '');
  if (!Array.isArray(tokens) || tokens.length === 0) return src;
  return src.replace(/[_＿]{2}\s*OP_TOK_(\d+)\s*[_＿]{2}/gi, (full, idxStr) => {
    const idx = Number(idxStr);
    return Number.isInteger(idx) && idx >= 0 && idx < tokens.length ? tokens[idx] : full;
  });
}

export function hashThoughtContent(text, targetLang = 'zh-CN', mode = 'machine') {
  const src = String(text || '').trim();
  let h = 2166136261;
  for (let i = 0; i < src.length; i++) {
    h ^= src.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `v1:${normalizeTargetLang(targetLang)}:${mode}:${src.length}:${(h >>> 0).toString(36)}`;
}

export function createThoughtFastCache(options = {}) {
  const storage = options.storage ?? null;
  const storageKey = options.storageKey || 'orca_prism_thought_fast_cache_v1';
  const maxMemEntries = Math.max(16, Number(options.maxMemEntries) || 1000);
  const maxStorageEntries = Math.max(16, Number(options.maxStorageEntries) || 180);
  const maxStorageBytes = Math.max(4096, Number(options.maxStorageBytes) || 180_000);

  const l1 = new Map();
  let l2Hydrated = false;
  let dirty = false;
  let hits = 0;
  let misses = 0;

  function l1Put(key, val) {
    if (l1.has(key)) l1.delete(key);
    else if (l1.size >= maxMemEntries) {
      const oldest = l1.keys().next().value;
      if (oldest !== undefined) l1.delete(oldest);
    }
    l1.set(key, val);
  }

  function hydrateL2Sync() {
    if (l2Hydrated) return;
    l2Hydrated = true;
    if (!storage || typeof storage.getItem !== 'function') return;
    try {
      const raw = storage.getItem(storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof k === 'string' && typeof v === 'string' && v.length > 0) l1Put(k, v);
      }
    } catch {}
  }

  function getSync(text, targetLang = 'zh-CN', mode = 'machine') {
    if (!l2Hydrated) hydrateL2Sync();
    const key = hashThoughtContent(text, targetLang, mode);
    if (!l1.has(key)) { misses++; return null; }
    const val = l1.get(key);
    l1.delete(key);
    l1.set(key, val);
    hits++;
    return val;
  }

  function set(text, targetLang, mode, translated) {
    if (typeof translated !== 'string' || !translated.trim()) return null;
    if (!l2Hydrated) hydrateL2Sync();
    const key = hashThoughtContent(text, targetLang, mode);
    l1Put(key, translated);
    dirty = true;
    return key;
  }

  function has(text, targetLang = 'zh-CN', mode = 'machine') {
    if (!l2Hydrated) hydrateL2Sync();
    return l1.has(hashThoughtContent(text, targetLang, mode));
  }

  function flush() {
    if (!dirty || !storage || typeof storage.setItem !== 'function') return false;
    const entries = Array.from(l1.entries());
    const out = {};
    const keys = [];
    let bytes = 2;
    let count = 0;
    for (let i = entries.length - 1; i >= 0 && count < maxStorageEntries; i--) {
      const [k, v] = entries[i];
      const cost = k.length + v.length + 8;
      if (bytes + cost > maxStorageBytes) continue;
      out[k] = v; keys.push(k); bytes += cost; count++;
    }
    let json = JSON.stringify(out);
    while (json.length > maxStorageBytes && keys.length > 0) {
      delete out[keys.pop()];
      json = JSON.stringify(out);
    }
    try { storage.setItem(storageKey, json); dirty = false; return true; } catch { return false; }
  }

  function clear() {
    l1.clear();
    dirty = false; hits = 0; misses = 0;
    if (storage && typeof storage.removeItem === 'function') {
      try { storage.removeItem(storageKey); } catch {}
    }
  }

  return {
    warm: hydrateL2Sync,
    getSync,
    set,
    has,
    flush,
    clear,
    stats: () => ({ l1Size: l1.size, hits, misses, l2Hydrated })
  };
}

// Self-contained browser widget reusing the exact pure logic above with ZERO HTTP fetch and ZERO #root DOM node insertion
export function buildThoughtTranslatorWidgetCode() {
  return `
  function createThoughtTranslatorWidget(shared) {
    var ORCA_TOOL_VERBS = ${JSON.stringify(ORCA_TOOL_VERBS)};
    var SORTED_VERB_KEYS = ${JSON.stringify(SORTED_VERB_KEYS)};
    var PROTECT_PATTERN = ${PROTECT_PATTERN.toString()};
    ${normalizeTargetLang.toString()}
    ${translateToolVerb.toString()}
    ${protectCodeAndPaths.toString()}
    ${restoreCodeAndPaths.toString()}
    ${hashThoughtContent.toString()}
    ${createThoughtFastCache.toString()}

    var REASONING_SEL = '[data-native-chat-message-tone="faint"]';
    var TOOL_SPAN_SEL = '[class*="group/event-row"] span.truncate, [class*="group/reasoning"] span.truncate, [data-native-chat-turn-activity] span, button[class*="group/tool-line"] span';
    var TOOL_CONTAINER_SEL = '[class*="group/event-row"], [class*="group/reasoning"], [data-native-chat-turn-activity], button[class*="group/tool-line"]';
    var STYLE_ID = 'orca-prism-thought-host-css';

    var mounted = false, active = false, cfg = null, observer = null, clickListener = null;
    var flushTimer = null, batchTimer = null, internalMut = false;
    var fastCache = null, lastLang = '', lastMode = '', lastDisplayMode = '';
    var pendingQueue = new Map(), inflight = new Map();
    var recByPara = new WeakMap(), origVerbByNode = new WeakMap(), lastVerbOutByNode = new WeakMap();
    var trackedParas = new Set(), trackedVerbNodes = new Set();

    function scheduleCacheFlush() {
      if (flushTimer || !active || !fastCache) return;
      flushTimer = shared.setTimeout(function () {
        flushTimer = null;
        if (fastCache) fastCache.flush();
      }, 600);
    }

    function ensureHostStyle(doc) {
      if (!doc || !doc.head) return;
      var st = doc.getElementById ? doc.getElementById(STYLE_ID) : null;
      if (!st) {
        st = doc.createElement('style');
        st.id = STYLE_ID;
        st.setAttribute('data-orca-prism-widget', 'thought');
        st.setAttribute('data-orca-prism-owned', '1');
        doc.head.appendChild(st);
      }
      var accent = shared.getAccent();
      var accentCol = (accent && accent.primary) || '#60a5fa';
      var css =
        '[data-orca-prism-thought-box="1"][data-orca-prism-thought-mode="bilingual"]::after{' +
        'content:attr(data-orca-prism-thought-tr);display:block;margin:5px 0 7px;padding:6px 10px;border-radius:8px;' +
        'font-size:12.5px;line-height:1.55;white-space:pre-wrap;word-break:break-word;' +
        'background:color-mix(in srgb,var(--chat-code-surface,rgba(16,18,26,0.74)) 88%,transparent);' +
        'border:1px solid rgba(148,163,184,0.2);border-left:2.5px solid ' + accentCol + ';' +
        'color:var(--chat-foreground,#e2e8f0);}' +
        '[data-orca-prism-thought-box="1"][data-orca-prism-thought-mode="immersive"]:not([data-orca-prism-thought-peek="1"]){' +
        'font-size:0!important;line-height:0!important;color:transparent!important;cursor:pointer;}' +
        '[data-orca-prism-thought-box="1"][data-orca-prism-thought-mode="immersive"]:not([data-orca-prism-thought-peek="1"])>*{' +
        'display:none!important;}' +
        '[data-orca-prism-thought-box="1"][data-orca-prism-thought-mode="immersive"]::after{' +
        'content:attr(data-orca-prism-thought-tr);display:block;margin:3px 0 5px;padding:5px 9px;border-radius:8px;' +
        'font-size:12.5px;line-height:1.55;white-space:pre-wrap;word-break:break-word;cursor:pointer;' +
        'background:color-mix(in srgb,var(--chat-code-surface,rgba(16,18,26,0.52)) 78%,transparent);' +
        'border-left:2.5px solid ' + accentCol + ';color:var(--chat-foreground,#e2e8f0);}';
      if (st.textContent !== css) st.textContent = css;
    }

    function applyTranslatedAttributes(paraEl, translated, hash, displayMode) {
      if (!paraEl) return;
      internalMut = true;
      try {
        paraEl.setAttribute('data-orca-prism-thought-box', '1');
        paraEl.setAttribute('data-orca-prism-thought-mode', displayMode === 'immersive' ? 'immersive' : 'bilingual');
        paraEl.setAttribute('data-orca-prism-thought-tr', String(translated || ''));
        if (displayMode !== 'immersive') paraEl.removeAttribute('data-orca-prism-thought-peek');
      } finally {
        internalMut = false;
      }
      recByPara.set(paraEl, { lastHash: hash, lastMode: displayMode });
      trackedParas.add(paraEl);
    }

    function clearParagraphAttributes() {
      trackedParas.forEach(function (paraEl) {
        if (!paraEl || !paraEl.removeAttribute) return;
        internalMut = true;
        try {
          paraEl.removeAttribute('data-orca-prism-thought-box');
          paraEl.removeAttribute('data-orca-prism-thought-mode');
          paraEl.removeAttribute('data-orca-prism-thought-tr');
          paraEl.removeAttribute('data-orca-prism-thought-peek');
        } finally {
          internalMut = false;
        }
        recByPara.delete(paraEl);
      });
      trackedParas.clear();
    }

    function restoreAllVerbs() {
      trackedVerbNodes.forEach(function (sp) {
        if (origVerbByNode.has(sp)) {
          internalMut = true;
          try {
            sp.textContent = origVerbByNode.get(sp);
            if (sp.removeAttribute) sp.removeAttribute('data-orca-prism-verb-tr');
          } catch (_) {} finally {
            internalMut = false;
          }
          origVerbByNode.delete(sp);
          lastVerbOutByNode.delete(sp);
        }
      });
      trackedVerbNodes.clear();
    }

    function processVerbSpan(sp, lang) {
      if (!sp || (sp.className && String(sp.className).indexOf('sr-only') >= 0)) return;
      if (sp.children && sp.children.length > 0) return;
      var curText = sp.textContent || '';
      if (origVerbByNode.has(sp) && lastVerbOutByNode.get(sp) !== curText) {
        origVerbByNode.set(sp, curText);
      }
      var raw = origVerbByNode.has(sp) ? origVerbByNode.get(sp) : curText;
      if (!raw || raw.length > 96) return;
      var tr = translateToolVerb(raw, lang);
      if (tr) {
        if (!origVerbByNode.has(sp)) {
          origVerbByNode.set(sp, raw);
          trackedVerbNodes.add(sp);
        }
        if (sp.textContent !== tr) {
          internalMut = true;
          try {
            sp.textContent = tr;
            if (sp.setAttribute) sp.setAttribute('data-orca-prism-verb-tr', '1');
          } finally {
            internalMut = false;
          }
        }
        lastVerbOutByNode.set(sp, tr);
      } else if (origVerbByNode.has(sp)) {
        internalMut = true;
        try {
          sp.textContent = raw;
          if (sp.removeAttribute) sp.removeAttribute('data-orca-prism-verb-tr');
        } finally {
          internalMut = false;
        }
        origVerbByNode.delete(sp);
        lastVerbOutByNode.delete(sp);
        trackedVerbNodes.delete(sp);
      }
    }

    function scanToolVerbsIn(scope) {
      if (!cfg || !cfg.translateToolVerbs || !scope) return;
      var lang = normalizeTargetLang(cfg.thoughtTargetLang || 'zh-CN');
      if (lang === 'en') {
        if (trackedVerbNodes.size > 0) restoreAllVerbs();
        return;
      }
      if (scope.matches && scope.matches(TOOL_SPAN_SEL)) {
        processVerbSpan(scope, lang);
        return;
      }
      if (!scope.querySelectorAll) return;
      var spans = scope.querySelectorAll(TOOL_SPAN_SEL);
      for (var i = 0; i < spans.length; i++) {
        processVerbSpan(spans[i], lang);
      }
    }

    function processParagraphSync(paraEl) {
      if (!active || !cfg || cfg.thoughtTranslate === 'off' || !paraEl) return;
      var raw = String(paraEl.textContent || '').trim();
      if (raw.length < 4) return;
      var lang = normalizeTargetLang(cfg.thoughtTargetLang || 'zh-CN');
      if (lang === 'en') return;
      var mode = cfg.thoughtTranslate;
      var displayMode = cfg.thoughtDisplayMode || 'bilingual';
      var hash = hashThoughtContent(raw, lang, mode);

      var existing = recByPara.get(paraEl);
      if (existing && existing.lastHash === hash && existing.lastMode === displayMode) return;

      // 0ms zero-flicker synchronous fast-cache path inside MutationObserver microtask
      var cached = fastCache ? fastCache.getSync(raw, lang, mode) : null;
      if (cached) {
        applyTranslatedAttributes(paraEl, cached, hash, displayMode);
        return;
      }
      if (shared.isHidden()) return;
      pendingQueue.set(hash, { paraEl: paraEl, raw: raw, lang: lang, mode: mode, displayMode: displayMode, hash: hash });
      if (!batchTimer) batchTimer = shared.setTimeout(flushBatchRpc, 80);
    }

    function flushBatchRpc() {
      batchTimer = null;
      if (!active || shared.isHidden() || pendingQueue.size === 0) return;
      var items = Array.from(pendingQueue.values());
      pendingQueue.clear();
      items.forEach(function (item) {
        if (inflight.has(item.hash)) return;
        var prot = protectCodeAndPaths(item.raw);
        var req = shared.callThought({
          text: prot.masked,
          targetLang: item.lang,
          mode: item.mode
        }).then(function (res) {
          inflight.delete(item.hash);
          if (!active || !res) return;
          var outRaw = typeof res === 'string' ? res : (res.translated || res.text || '');
          if (!outRaw) return;
          var restored = restoreCodeAndPaths(outRaw, prot.tokens);
          if (fastCache) { fastCache.set(item.raw, item.lang, item.mode, restored); scheduleCacheFlush(); }
          if (item.paraEl && item.paraEl.isConnected !== false) {
            applyTranslatedAttributes(item.paraEl, restored, item.hash, item.displayMode);
          }
        }).catch(function () { inflight.delete(item.hash); });
        inflight.set(item.hash, req);
      });
    }

    function scanReasoningPanel(panel) {
      if (!panel || !panel.querySelectorAll) return;
      var paras = panel.querySelectorAll('p, li, blockquote');
      if (paras.length > 0) {
        for (var j = 0; j < paras.length; j++) processParagraphSync(paras[j]);
      } else {
        processParagraphSync(panel);
      }
    }

    function scanRootSync(rootNode) {
      if (!active || !rootNode || !rootNode.querySelectorAll) return;
      if (cfg && cfg.thoughtTranslate !== 'off') {
        if (rootNode.matches && rootNode.matches(REASONING_SEL)) {
          scanReasoningPanel(rootNode);
        }
        var panels = rootNode.querySelectorAll(REASONING_SEL);
        for (var i = 0; i < panels.length; i++) scanReasoningPanel(panels[i]);
      }
      if (cfg && cfg.translateToolVerbs) {
        scanToolVerbsIn(rootNode);
      }
    }

    function bindImmersivePeekClick(doc, enable) {
      if (!doc || typeof doc.addEventListener !== 'function') return;
      if (enable && !clickListener) {
        clickListener = function (ev) {
          if (!active || !ev || !ev.target || typeof ev.target.closest !== 'function') return;
          var box = ev.target.closest('[data-orca-prism-thought-box="1"][data-orca-prism-thought-mode="immersive"]');
          if (!box) return;
          internalMut = true;
          try {
            if (box.getAttribute('data-orca-prism-thought-peek') === '1') box.removeAttribute('data-orca-prism-thought-peek');
            else box.setAttribute('data-orca-prism-thought-peek', '1');
          } finally {
            internalMut = false;
          }
        };
        doc.addEventListener('click', clickListener);
      } else if (!enable && clickListener) {
        doc.removeEventListener('click', clickListener);
        clickListener = null;
      }
    }

    function startObserver() {
      if (observer) return;
      var doc = shared.getDoc();
      var MO = shared.getWin().MutationObserver || (typeof MutationObserver === 'function' ? MutationObserver : null);
      if (!MO || !doc || !doc.body) return;
      observer = new MO(function (records) {
        if (!active || internalMut) return;
        for (var i = 0; i < records.length; i++) {
          var r = records[i];
          if (r.type === 'characterData' && r.target && r.target.parentElement) {
            var pe = r.target.parentElement;
            var rp = pe.closest ? pe.closest(REASONING_SEL) : null;
            if (rp) scanReasoningPanel(rp);
            else if (cfg && cfg.translateToolVerbs && pe.closest && pe.closest(TOOL_CONTAINER_SEL)) {
              scanToolVerbsIn(pe.closest(TOOL_CONTAINER_SEL));
            }
            continue;
          }
          if (!r.addedNodes) continue;
          for (var j = 0; j < r.addedNodes.length; j++) {
            var nd = r.addedNodes[j];
            if (!nd || nd.nodeType !== 1 || (nd.getAttribute && nd.getAttribute('data-orca-prism-widget'))) continue;
            if (nd.matches && nd.matches(REASONING_SEL)) scanReasoningPanel(nd);
            else if (nd.closest && nd.closest(REASONING_SEL)) scanReasoningPanel(nd.closest(REASONING_SEL));
            else if (nd.matches && nd.matches(TOOL_CONTAINER_SEL)) scanToolVerbsIn(nd);
            else if (nd.querySelectorAll) scanRootSync(nd);
          }
        }
      });
      observer.observe(doc.body, { childList: true, subtree: true, characterData: true });
    }

    function teardownActive() {
      active = false;
      var doc = shared.getDoc();
      bindImmersivePeekClick(doc, false);
      if (observer) { try { observer.disconnect(); } catch (_) {} observer = null; }
      if (flushTimer) { shared.clearTimeout(flushTimer); flushTimer = null; }
      if (batchTimer) { shared.clearTimeout(batchTimer); batchTimer = null; }
      pendingQueue.clear(); inflight.clear();
      clearParagraphAttributes();
      restoreAllVerbs();
      var st = doc && doc.getElementById ? doc.getElementById(STYLE_ID) : null;
      if (st && st.parentNode) st.parentNode.removeChild(st);
    }

    return {
      id: 'thoughtTranslator',
      mount: function () {
        mounted = true;
        fastCache = createThoughtFastCache({ storage: shared.getStorage() });
        fastCache.warm();
      },
      update: function (state) {
        if (!mounted) return;
        cfg = (state && state.config) || {};
        var wantParagraphs = cfg.companionEnabled !== false && cfg.thoughtTranslate && cfg.thoughtTranslate !== 'off';
        var wantVerbs = cfg.companionEnabled !== false && Boolean(cfg.translateToolVerbs) && cfg.thoughtTranslate !== 'off';
        if (!wantParagraphs && !wantVerbs) {
          if (active) teardownActive();
          return;
        }
        var nextLang = normalizeTargetLang(cfg.thoughtTargetLang || 'zh-CN');
        var nextMode = String(cfg.thoughtTranslate || 'off');
        var nextDisplay = String(cfg.thoughtDisplayMode || 'bilingual');
        if (active && (nextLang !== lastLang || nextMode !== lastMode || nextDisplay !== lastDisplayMode)) {
          pendingQueue.clear();
          clearParagraphAttributes();
        }
        if (!cfg.translateToolVerbs && trackedVerbNodes.size > 0) {
          restoreAllVerbs();
        }
        lastLang = nextLang;
        lastMode = nextMode;
        lastDisplayMode = nextDisplay;
        active = true;
        var doc = shared.getDoc();
        ensureHostStyle(doc);
        bindImmersivePeekClick(doc, nextDisplay === 'immersive');
        startObserver();
        scanRootSync(doc);
      },
      onVisibilityChange: function (hidden) {
        if (hidden && batchTimer) { shared.clearTimeout(batchTimer); batchTimer = null; }
        else if (!hidden && active && pendingQueue.size > 0 && !batchTimer) batchTimer = shared.setTimeout(flushBatchRpc, 80);
      },
      unmount: function () { teardownActive(); fastCache = null; mounted = false; }
    };
  }
`;
}
