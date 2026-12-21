/* 中医跟诊病例记录 —— 纯前端，数据保存在浏览器 localStorage */
(function () {
  'use strict';

  var LS_PATIENTS = 'tcm_patients_v2';
  var LS_PATIENTS_OLD = 'tcm_patients_v1';
  var LS_KB_CUSTOM = 'tcm_kb_custom_v1';

  // 内置知识库（来自 kb/*.js，加载失败时降级为空数组）
  function pairName(p) { return (p.a || '') + '·' + (p.b || ''); }
  function entryKey(type, x) { return type === 'pairs' ? pairName(x) : (x.name || x.term); }
  function normalizedEntryKey(type, x) {
    var key = String(entryKey(type, x) || '').trim();
    if (type === 'pairs') return key.split('·').sort().join('·');
    return key;
  }
  function mergeTextValues(a, b, separator) {
    var parts = String(a || '').split(separator).map(function (x) { return x.trim(); }).filter(Boolean);
    String(b || '').split(separator).forEach(function (x) {
      x = x.trim();
      if (x && parts.indexOf(x) < 0) parts.push(x);
    });
    return parts.join(separator === '、' ? '、' : '；');
  }
  function mergeEntry(oldEntry, newEntry) {
    var out = {};
    Object.keys(oldEntry).forEach(function (k) { out[k] = oldEntry[k]; });
    Object.keys(newEntry).forEach(function (k) {
      var incoming = newEntry[k], current = out[k];
      if (k === 'syndromes' && Array.isArray(incoming)) {
        var merged = Array.isArray(current) ? current.slice() : [];
        incoming.forEach(function (s) {
          var found = -1;
          merged.forEach(function (old, i) { if (old.name === s.name) found = i; });
          if (found >= 0) merged[found] = mergeEntry(merged[found], s);
          else merged.push(s);
        });
        out[k] = merged;
      } else if ((k === 'alias' || k === 'source') && current && incoming) {
        out[k] = mergeTextValues(current, incoming, k === 'alias' ? '、' : '；');
      } else if (incoming !== '' && incoming !== null && incoming !== undefined) {
        out[k] = incoming;
      } else if (current === undefined) {
        out[k] = incoming;
      }
    });
    return out;
  }
  function mergeKB(groups, fixedType) {
    var out = [], positions = {};
    groups.forEach(function (list) {
      (list || []).forEach(function (x) {
        var type = fixedType || (x.a !== undefined ? 'pairs' : '');
        var key = normalizedEntryKey(type, x);
        if (!key) { out.push(x); return; }
        if (positions[key] !== undefined) out[positions[key]] = mergeEntry(out[positions[key]], x);
        else { positions[key] = out.length; out.push(x); }
      });
    });
    return out;
  }
  var HERBS = mergeKB([
    typeof KB_HERBS !== 'undefined' ? KB_HERBS : [],
    typeof KB_HERBS_EXTRA !== 'undefined' ? KB_HERBS_EXTRA : [],
    typeof KB_PROCESSED !== 'undefined' ? KB_PROCESSED : []
  ], 'herbs');
  if (typeof KB_CLINICAL_DOSES !== 'undefined') {
    HERBS.forEach(function (h) {
      if (KB_CLINICAL_DOSES[h.name]) h.dosage = KB_CLINICAL_DOSES[h.name];
    });
  }
  var FORMULAS = mergeKB([
    typeof KB_FORMULAS !== 'undefined' ? KB_FORMULAS : [],
    typeof KB_FORMULAS_EXTRA !== 'undefined' ? KB_FORMULAS_EXTRA : [],
    typeof KB_FORMULAS_HANDBOOK !== 'undefined' ? KB_FORMULAS_HANDBOOK : [],
    typeof KB_CLINICAL_FORMULAS !== 'undefined' ? KB_CLINICAL_FORMULAS : []
  ], 'formulas');
  var DISEASES = mergeKB([
    typeof KB_DISEASES !== 'undefined' ? KB_DISEASES : [],
    typeof KB_CLINICAL_DISEASES !== 'undefined' ? KB_CLINICAL_DISEASES : []
  ], 'diseases');
  var SYNDROMES = mergeKB([
    typeof KB_SYNDROMES !== 'undefined' ? KB_SYNDROMES : [],
    typeof KB_CLINICAL_SYNDROMES !== 'undefined' ? KB_CLINICAL_SYNDROMES : []
  ], 'syndromes');
  var SIGNS = typeof KB_SIGNS !== 'undefined' ? KB_SIGNS : [];
  var WESTERN = mergeKB([
    typeof KB_WESTERN !== 'undefined' ? KB_WESTERN : [],
    typeof KB_WESTERN_INTERNAL !== 'undefined' ? KB_WESTERN_INTERNAL : [],
    typeof KB_CLINICAL_WESTERN !== 'undefined' ? KB_CLINICAL_WESTERN : []
  ], 'western');
  var LABS = typeof KB_LABS !== 'undefined' ? KB_LABS : [];
  var PAIRS = mergeKB([
    typeof KB_PAIRS !== 'undefined' ? KB_PAIRS : [],
    typeof KB_PAIRS_EXTRA !== 'undefined' ? KB_PAIRS_EXTRA : [],
    typeof KB_PAIRS_BOOK !== 'undefined' ? KB_PAIRS_BOOK : []
  ], 'pairs');
  var SYMPTOMS = typeof KB_SYMPTOMS !== 'undefined' ? KB_SYMPTOMS : [];
  var DRUGS = typeof KB_DRUGS !== 'undefined' ? KB_DRUGS : [];

  // 常用中医字拼音首字母表（用于证型/治法等动态联想）
  var PY_CHARS = {
    a: '安碍', b: '表闭痹不惫便包膀鼻崩补白病搏半百并勃躄贲', c: '除炽肠乘喘虫痤疮叉畅冲沉迟赤颤忡刺弛出齿', d: '定涤胆导疸毒道动窦带大得瘅打盗多梦掉吊断', e: '遏呃耳恶儿', f: '风犯肺发奋扶腑分肥腹肤浮复粉房',
    g: '感甘归肝高冠固关膏更格攻膈胱骨归谷功宫', h: '寒豁耗火回和黄缓汗海互后恢活滑厚化吼合核颌', j: '解降健金悸惊精焦节结积疾机筋痉绝俱经浸急交夹津君煎酒脊季渐肌见颊',
    k: '咳亏客渴口溃开恐苦亢枯困块', l: '凉理冷凌络淋路劳聋痢癃漏虑两乱裂利里沥历挛列留流癗栗来力肋', m: '冒脉满秘鸣慢命门麻面明眠寐目瞑梅糜梦', n: '凝内逆宁尿年溺纳脑难女脓能', o: '呕',
    p: '脾平定痞排疲胖癖帕破培平迫偏澼', q: '清祛气潜窍怯侵前强青曲期腔脐起龋', r: '热润濡柔染任乳妊人扰弱肉', s: '束暑湿伤嗽疏散肃神水失搜食升盛涩顺衰三森渗收石肾上山生髓舒摄损杀塞双娠时身遂室少缩事色四',
    t: '土痛通调停吐退糖头痰填瘫脱提溏腿听吞团涕', w: '温胃旺外微卫痿完脘无五弯萎', x: '辛虚袭哮血心泄行息眩邪胁消下性胸煦陷荨小须宣泻新相腺休先斜线', y: '益阴郁蕴阳引原压瘀饮以疫壅液腰月痒疡炎遗营噎淫渊瘾牙育晕养抑于运元约哕咽眼与',
    z: '证滋燥止镇志足肿滞浊振壮着蠲脂脏蒸重佐注中阻胀滞知渍助增疹诸真怔卒躁自障潴震综征子'
  };
  function toPy(s) {
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var c = s[i], found = typeof PY_EXTRA !== 'undefined' && PY_EXTRA[c] ? PY_EXTRA[c] : '';
      if (!found) {
        for (var k in PY_CHARS) {
          if (PY_CHARS[k].indexOf(c) >= 0) { found = k; break; }
        }
      }
      if (!found) return null;
      out += found;
    }
    return out;
  }

  // ---------- 数据存取 ----------
  function loadJSON(key, fallback) {
    try {
      var v = JSON.parse(localStorage.getItem(key));
      return v === null || v === undefined ? fallback : v;
    } catch (e) { return fallback; }
  }

  var patients = loadJSON(LS_PATIENTS, null);
  if (patients === null) patients = loadJSON(LS_PATIENTS_OLD, []);
  var customKB = loadJSON(LS_KB_CUSTOM, { herbs: [], formulas: [], diseases: [], signs: [] });
  customKB.herbs = customKB.herbs || [];
  customKB.formulas = customKB.formulas || [];
  customKB.diseases = customKB.diseases || [];
  customKB.signs = customKB.signs || [];
  customKB.suppress = customKB.suppress || [];
  ['herbs', 'formulas', 'diseases', 'signs', 'western', 'drugs', 'labs', 'symptoms', 'syndromes', 'pairs'].forEach(function (k) {
    customKB[k] = mergeKB([customKB[k] || []], k);
  });

  var LS_KB_FAVORITES = 'tcm_kb_favorites_v1';
  var favoriteKB = loadJSON(LS_KB_FAVORITES, []);
  function favoriteKey(type, name) {
    if (type === 'pairs') name = String(name).split('·').sort().join('·');
    return type + '|' + name;
  }
  function isFavorite(type, name) {
    return favoriteKB.indexOf(favoriteKey(type, name)) >= 0;
  }
  function toggleFavorite(type, name) {
    var key = favoriteKey(type, name), index = favoriteKB.indexOf(key);
    if (index >= 0) favoriteKB.splice(index, 1);
    else favoriteKB.push(key);
    localStorage.setItem(LS_KB_FAVORITES, JSON.stringify(favoriteKB));
    return index < 0;
  }
  function favoriteEntryInfo(entry) {
    if (!entry) return null;
    var type = { disease: 'diseases', alias: 'diseases', syndrome: 'syndromes', sign: 'signs', formula: 'formulas', western: 'western', symptom: 'symptoms', drug: 'drugs', lab: 'labs', herb: 'herbs' }[entry.type];
    if (!type) return null;
    return { type: type, name: entry.data.name || entry.data.term };
  }
  function isFavoriteTerm(term) {
    var info = favoriteEntryInfo(buildTermIndex()[term]);
    return !!(info && isFavorite(info.type, info.name));
  }

  function isSuppressed(type, name) {
    return customKB.suppress.indexOf(type + '|' + name) >= 0;
  }
  function vis(list, type) {
    return list.filter(function (x) { return !isSuppressed(type, entryKey(type, x)); });
  }
  var ENTRY_CACHE = {};
  function cachedMergedEntries(key, groups, type) {
    if (!ENTRY_CACHE[key]) ENTRY_CACHE[key] = mergeKB(groups, type);
    return ENTRY_CACHE[key];
  }
  function allHerbEntries() {
    if (ENTRY_CACHE.herbs) return ENTRY_CACHE.herbs;
    var all = mergeKB([vis(HERBS, 'herbs'), customKB.herbs], 'herbs');
    all.forEach(function (h) {
      if (!h.py) h.py = toPy(h.name) || '';
      if (!h.parent) return;
      var parent = all.find(function (x) { return x.name === h.parent; });
      if (!parent) return;
      ['cat', 'dosage', 'nature', 'effect', 'usage', 'caution'].forEach(function (field) {
        if (!h[field] && parent[field]) h[field] = parent[field];
      });
    });
    ENTRY_CACHE.herbs = all;
    return all;
  }
  function allFormulaEntries() { return cachedMergedEntries('formulas', [vis(FORMULAS, 'formulas'), customKB.formulas], 'formulas'); }
  function allDiseaseEntries() { return cachedMergedEntries('diseases', [vis(DISEASES, 'diseases'), customKB.diseases], 'diseases'); }
  function allWesternEntries() { return cachedMergedEntries('western', [vis(WESTERN, 'western'), customKB.western], 'western'); }
  function allIndependentSyndromes() { return cachedMergedEntries('syndromes', [vis(SYNDROMES, 'syndromes'), customKB.syndromes], 'syndromes'); }
  function allPairEntries() { return cachedMergedEntries('pairs', [vis(PAIRS, 'pairs'), customKB.pairs], 'pairs'); }

  function persist() {
    try { localStorage.setItem(LS_PATIENTS, JSON.stringify(patients)); return true; }
    catch (e) {
      setStatus('保存失败：存储空间不足');
      toast('浏览器存储空间不足，请先导出备份并删除不需要的图片');
      return false;
    }
  }
  function persistKB() {
    ENTRY_CACHE = {};
    TERM_INDEX = null;
    TREAT_INDEX = null;
    try { localStorage.setItem(LS_KB_CUSTOM, JSON.stringify(customKB)); return true; }
    catch (e) { toast('知识库保存失败：浏览器存储空间不足'); return false; }
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  // 分组注册表（空组也能存在；删除组即从注册表移除并解除患者归属）
  var LS_GROUPS = 'tcm_groups_v1';
  var groupRegistry = loadJSON(LS_GROUPS, []);
  function persistGroups() { localStorage.setItem(LS_GROUPS, JSON.stringify(groupRegistry)); }
  function patientFolders(p) {
    return Array.isArray(p.folders) ? p.folders : [];
  }
  function addToGroup(p, g) {
    p.folders = patientFolders(p);
    if (p.folders.indexOf(g) < 0) p.folders.push(g);
  }
  function removeFromGroup(p, g) {
    p.folders = patientFolders(p).filter(function (x) { return x !== g; });
  }
  function allGroups() {
    var set = groupRegistry.slice();
    patients.forEach(function (p) {
      patientFolders(p).forEach(function (f) {
        if (set.indexOf(f) < 0) set.push(f);
      });
    });
    return set;
  }
  // 旧字段迁移：folder(字符串) → folders(数组)
  patients.forEach(function (p) {
    if (!Array.isArray(p.folders)) {
      p.folders = p.folder ? [p.folder] : [];
      delete p.folder;
    }
  });

  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function ageFromBirthDate(birthDate, onDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate || '')) return '';
    var parts = birthDate.split('-').map(Number);
    var birth = new Date(parts[0], parts[1] - 1, parts[2]);
    var today = new Date();
    if (/^\d{4}-\d{2}-\d{2}$/.test(onDate || '')) {
      var ref = onDate.split('-').map(Number);
      today = new Date(ref[0], ref[1] - 1, ref[2]);
    }
    if (birth.getFullYear() !== parts[0] || birth.getMonth() !== parts[1] - 1 || birth.getDate() !== parts[2] || birth > today) return '';
    var age = today.getFullYear() - parts[0];
    if (today.getMonth() < parts[1] - 1 || (today.getMonth() === parts[1] - 1 && today.getDate() < parts[2])) age--;
    return String(age);
  }
  function normalizeBirthDate(value) {
    var s = String(value || '').trim();
    var m = s.match(/^(\d{4})\D+(\d{1,2})\D+(\d{1,2})\D*$/);
    if (!m && /^\d{8}$/.test(s)) m = [s, s.slice(0, 4), s.slice(4, 6), s.slice(6, 8)];
    if (!m) return '';
    var normalized = m[1] + '-' + ('0' + Number(m[2])).slice(-2) + '-' + ('0' + Number(m[3])).slice(-2);
    return ageFromBirthDate(normalized) === '' ? '' : normalized;
  }
  function displayAge(p) {
    if (p.birthDate) return ageFromBirthDate(p.birthDate);
    return p.age === undefined ? '' : String(p.age);
  }
  function displayAgeAtVisit(p, v) {
    return ageFromBirthDate(p.birthDate, v.visitDate) || displayAge(p);
  }
  function visitAgeText(p, v) {
    var age = displayAgeAtVisit(p, v);
    return age === '' ? '—' : (p.birthDateApprox ? '约' : '') + age + '岁';
  }
  function chiefComplaint(v) {
    var m = (v.condition || '').match(/(?:^|\n)主诉：([^\n]*)/);
    return m ? m[1].trim() : '';
  }
  function diagnosisList(v) {
    var out = [];
    [v.tcmDiagnosis, v.syndrome, v.westernDiagnosis].forEach(function (value) {
      (value || '').split('、').forEach(function (name) {
        name = name.trim();
        if (name && out.indexOf(name) < 0) out.push(name);
      });
    });
    return out;
  }

  function findPatient(id) {
    for (var i = 0; i < patients.length; i++) if (patients[i].id === id) return patients[i];
    return null;
  }
  function findVisit(patient, vid) {
    for (var i = 0; i < patient.visits.length; i++) if (patient.visits[i].id === vid) return patient.visits[i];
    return null;
  }
  var COND_LABELS = ['主诉：', '现病史：', '既往史：', '月经史：', '四诊：'];
  function conditionTemplate(menstrualHistory) {
    return COND_LABELS.map(function (label) {
      return label + (label === '月经史：' ? (menstrualHistory || '') : '');
    }).join('\n');
  }
  function newVisit() {
    var t = new Date();
    return {
      id: uid(), updatedAt: Date.now(),
      visitDate: t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2),
      condition: conditionTemplate(''), menstrualHistory: '',
      tcmDiagnosis: '', syndrome: '', westernDiagnosis: '',
      treatment: '',
      herbs: [],
      prescriptionNote: '',
      notes: '', noteImages: []
    };
  }
  function sortedVisits(p) {
    return p.visits.slice().sort(function (a, b) { return b.updatedAt - a.updatedAt; });
  }

  // 旧版就诊记录字段迁移（v1 → v3）
  function migrateVisit(v) {
    if (v.condition === undefined) {
      var parts = [];
      [['主诉', v.chiefComplaint], ['现病史', v.presentIllness], ['既往史', v.pastHistory],
       ['过敏史', v.allergyHistory], ['望诊', v.inspection], ['闻诊', v.auscultation],
       ['问诊', v.inquiry], ['舌象', v.tongue], ['脉象', v.pulse]].forEach(function (pair) {
        if (pair[1]) parts.push(pair[0] + '：' + pair[1]);
      });
      v.condition = parts.join('\n');
      var notes = [];
      [['针灸及其他疗法', v.acupuncture], ['医嘱', v.advice], ['跟诊体会', v.reflection]].forEach(function (pair) {
        if (pair[1]) notes.push(pair[0] + '：' + pair[1]);
      });
      v.notes = notes.join('\n');
      v.treatment = v.treatmentPrinciple || '';
      v.prescriptionNote = v.prescription || '';
      v.herbs = [];
    }
    v.menstrualHistory = v.menstrualHistory || '';
    if (v.condition) {
      var menstrualLine = v.condition.match(/(?:^|\n)月经史：([^\n]*)/);
      if (menstrualLine) {
        v.menstrualHistory = menstrualLine[1].trim() || v.menstrualHistory;
      } else {
        var line = '月经史：' + v.menstrualHistory;
        if (/(?:^|\n)四诊：/.test(v.condition)) {
          v.condition = v.condition.replace(/(^|\n)四诊：/, function (_, lead) {
            return lead + line + '\n四诊：';
          });
        } else {
          v.condition += '\n' + line;
        }
      }
    } else if (v.menstrualHistory) {
      v.condition = conditionTemplate(v.menstrualHistory);
    }
    v.noteImages = (Array.isArray(v.noteImages) ? v.noteImages : []).filter(function (img) {
      return img && typeof img.dataUrl === 'string' && img.dataUrl.indexOf('data:image/') === 0;
    });
    v.herbs = Array.isArray(v.herbs) ? v.herbs : [];
    return v;
  }
  function setBirthYearFromAge(p, value) {
    var age = parseInt(value, 10);
    if (isNaN(age) || age < 0 || age > 120) return false;
    var hadBirthDate = !!normalizeBirthDate(p.birthDate);
    var parts = hadBirthDate ? p.birthDate.split('-').map(Number) : [0, 1, 1];
    var today = new Date();
    var year = today.getFullYear() - age;
    if (today.getMonth() + 1 < parts[1] || (today.getMonth() + 1 === parts[1] && today.getDate() < parts[2])) year--;
    var day = Math.min(parts[2], new Date(year, parts[1], 0).getDate());
    p.birthDate = year + '-' + pad(parts[1]) + '-' + pad(day);
    if (!hadBirthDate) p.birthDateApprox = true;
    return true;
  }
  function ensureApproximateBirthDate(p) {
    if (p.birthDate) {
      if (p.birthDateApprox && /-07-01$/.test(p.birthDate)) {
        p.birthDate = p.birthDate.slice(0, 4) + '-01-01';
        return true;
      }
      return false;
    }
    if (p.age === undefined || String(p.age).trim() === '') return false;
    var age = parseInt(p.age, 10);
    if (isNaN(age) || age < 0 || age > 120) return false;
    p.birthDate = (new Date().getFullYear() - age) + '-01-01';
    p.birthDateApprox = true;
    return true;
  }
  var initialMigrationDirty = false;
  patients.forEach(function (p) {
    function migrationSnapshot() {
      return JSON.stringify([p.birthDate, p.birthDateApprox, (p.visits || []).map(function (v) {
        return [v.condition, v.menstrualHistory];
      })]);
    }
    var before = migrationSnapshot();
    p.visits = (p.visits || []).map(migrateVisit);
    ensureApproximateBirthDate(p);
    if (before !== migrationSnapshot()) initialMigrationDirty = true;
  });
  if (initialMigrationDirty) persist();

  // ---------- 词条索引（用于悬浮弹窗） ----------
  var TERM_INDEX = null;
  function addTerm(term, entry) {
    if (!term) return;
    if (!TERM_INDEX[term] || (TERM_INDEX[term].type === 'alias' && entry.type !== 'alias')) {
      TERM_INDEX[term] = entry;
    }
  }
  function buildTermIndex() {
    if (TERM_INDEX) return TERM_INDEX;
    TERM_INDEX = {};
    allDiseaseEntries().forEach(function (d) {
      addTerm(d.name, { type: 'disease', data: d });
      (d.alias || '').split(/[、,，]/).forEach(function (a) {
        a = a.trim();
        if (a) addTerm(a, { type: 'alias', data: d });
      });
      (d.syndromes || []).forEach(function (s) {
        addTerm(s.name, { type: 'syndrome', data: s, parent: d });
        addTerm(s.name.replace(/证$/, ''), { type: 'syndrome', data: s, parent: d });
      });
    });
    allIndependentSyndromes().forEach(function (s) {
      addTerm(s.name, { type: 'syndrome', data: s });
      addTerm(s.name.replace(/证$/, ''), { type: 'syndrome', data: s });
    });
    var allSigns = mergeKB([vis(SIGNS, 'signs'), customKB.signs], 'signs');
    allSigns.forEach(function (s) { addTerm(s.term, { type: 'sign', data: s }); });
    // 舌脉常见口语变体
    var SIGN_ALIAS = { '裂纹': '裂纹舌', '舌体胖大': '胖大舌', '舌胖大': '胖大舌', '舌胖': '胖大舌', '齿痕': '齿痕舌', '齿印': '齿痕舌', '苔腻': '苔白腻', '舌苔厚': '苔白厚' };
    for (var sa in SIGN_ALIAS) {
      var st = SIGN_ALIAS[sa];
      for (var si = 0; si < allSigns.length; si++) {
        if (allSigns[si].term === st) { addTerm(sa, { type: 'alias', data: { term: sa, category: '舌象', indicates: allSigns[si].indicates, related: '见「' + st + '」：' + (allSigns[si].related || ''), formulas: allSigns[si].formulas } }); break; }
      }
    }
    allFormulaEntries().forEach(function (f) { addTerm(f.name, { type: 'formula', data: f }); });
    allHerbEntries().forEach(function (h) { addTerm(h.name, { type: 'herb', data: h }); });
    allWesternEntries().forEach(function (w) { addTerm(w.name, { type: 'western', data: w }); });
    mergeKB([vis(LABS, 'labs'), customKB.labs], 'labs').forEach(function (l) {
      addTerm(l.term, { type: 'lab', data: l });
      (l.alias || '').split(/[、,，]/).forEach(function (a) {
        a = a.trim();
        if (a && a.length >= 2) addTerm(a, { type: 'lab', data: l });
      });
    });
    mergeKB([vis(SYMPTOMS, 'symptoms'), customKB.symptoms], 'symptoms').forEach(function (s) {
      addTerm(s.term, { type: 'symptom', data: s });
      (s.alias || '').split(/[、,，]/).forEach(function (a) {
        a = a.trim();
        if (a && a.length >= 2) addTerm(a, { type: 'symptom', data: s });
      });
    });
    mergeKB([vis(DRUGS, 'drugs'), customKB.drugs], 'drugs').forEach(function (d) {
      addTerm(d.name, { type: 'drug', data: d });
      (d.alias || '').split(/[、,，]/).forEach(function (a) {
        a = a.trim();
        if (a && a.length >= 2) addTerm(a, { type: 'drug', data: d });
      });
    });
    return TERM_INDEX;
  }

  // 在文本中识别词条（长词条优先，去掉被更长词条包含的）
  var PULSE_CHARS = '浮沉迟数弦细滑涩弱濡紧缓洪结代虚实芤革伏牢疾动微大长短';
  var COAT_CHARS = '薄白黄腻厚燥滑腐剥灰黑润少无积微黏';
  function isSubseq(sub, str) {
    var i = 0;
    for (var j = 0; j < str.length && i < sub.length; j++) if (str[j] === sub[i]) i++;
    return i === sub.length;
  }
  function detectTerms(text) {
    if (!text) return [];
    var idx = buildTermIndex();
    var found = [];
    var term, i;
    // 1. 直接包含
    for (term in idx) {
      if (term.length >= 2 && text.indexOf(term) >= 0) found.push(term);
    }
    // 2. 两字病名宽松匹配：如「头颠顶部疼痛」→ 头痛（首尾字之间允许插入 0-4 个非标点字）
    for (term in idx) {
      if (term.length === 2 && (idx[term].type === 'disease' || idx[term].type === 'alias') && found.indexOf(term) < 0) {
        var re = new RegExp(term.charAt(0) + '[^，。；、！？!?,;\\s]{0,4}' + term.charAt(1));
        if (re.test(text)) found.push(term);
      }
    }
    // 3. 脉象聚合拆分：「脉弦滑细数」→ 脉弦、脉细、脉滑、脉数；整体是已知相兼脉则用整体
    var pm = text.match(new RegExp('脉[' + PULSE_CHARS + ']{1,6}', 'g'));
    if (pm) {
      pm.forEach(function (seg) {
        if (idx[seg]) {
          if (found.indexOf(seg) < 0) found.push(seg);
          return;
        }
        // 聚合整体不是词条：先剔除落在聚合内的部分脉词条（来自直接包含匹配），再逐字拆分
        found = found.filter(function (t) {
          return !(t.charAt(0) === '脉' && seg.indexOf(t) >= 0);
        });
        var body = seg.slice(1);
        for (i = 0; i < body.length; i++) {
          var one = '脉' + body[i];
          if (idx[one] && found.indexOf(one) < 0) found.push(one);
        }
      });
    }
    // 4. 舌苔复合描述拆分：「苔薄白微腻」→ 苔薄白、苔白腻（子序列匹配已知苔类词条）
    var cm = text.match(new RegExp('苔[' + COAT_CHARS + ']{1,6}', 'g'));
    if (cm) {
      cm.forEach(function (seg) {
        if (idx[seg]) {
          if (found.indexOf(seg) < 0) found.push(seg);
          return;
        }
        var body = seg.slice(1);
        if (body.length < 2) return;
        SIGNS.forEach(function (s) {
          if (s.term.charAt(0) === '苔' && s.term.length >= 3 && s.term !== seg &&
              isSubseq(s.term.slice(1), body) && found.indexOf(s.term) < 0) {
            found.push(s.term);
          }
        });
      });
    }
    // 去掉被更长词条包含的短词条
    found = found.filter(function (t) {
      return !found.some(function (o) { return o !== t && o.indexOf(t) >= 0; });
    });
    return found;
  }

  // ---------- 悬浮弹窗 ----------
  var popEl = null;
  var popHideTimer = null;

  function popContent(type, data, parent) {
    var h = '';
    if (type === 'disease' || type === 'alias') {
      h += '<div class="kp-title">' + esc(data.name) + '</div>';
      if (data.alias) h += '<div class="kp-meta">中医病名/相关：' + esc(data.alias) + '</div>';
      (data.syndromes || []).forEach(function (s) {
        h += '<div class="kp-syn"><b>' + esc(s.name) + '</b>　' + esc(s.symptoms || '') +
          '<div class="kp-meta">舌脉：' + esc([s.tongue, s.pulse].filter(Boolean).join('，')) +
          '　治法：' + esc(s.treatment || '') + '　方：' + esc(s.formulas || '') + '</div></div>';
      });
      if (data.note) h += '<div class="kp-row">' + esc(data.note).replace(/\n/g, '<br>') + '</div>';
    } else if (type === 'syndrome') {
      h += '<div class="kp-title">' + esc(data.name) + (parent ? '<span class="kp-meta">　所属：' + esc(parent.name) + '</span>' : '') + '</div>';
      if (data.cat) h += '<div class="kp-meta">' + esc(data.cat) + '</div>';
      if (data.symptoms) h += '<div class="kp-row"><b>证候表现</b>　' + esc(data.symptoms) + '</div>';
      if (data.tongue) h += '<div class="kp-row"><b>舌象</b>　' + esc(data.tongue) + '</div>';
      if (data.pulse) h += '<div class="kp-row"><b>脉象</b>　' + esc(data.pulse) + '</div>';
      if (data.treatment) h += '<div class="kp-row"><b>治法</b>　' + esc(data.treatment) + '</div>';
      if (data.formulas) h += '<div class="kp-row"><b>代表方</b>　' + esc(data.formulas) + '</div>';
      if (data.note) h += '<div class="kp-row"><b>辨证说明</b>　' + esc(data.note) + '</div>';
      if (data.source) h += '<div class="kp-meta">来源：' + esc(data.source) + '</div>';
    } else if (type === 'sign') {
      h += '<div class="kp-title">' + esc(data.term) + '<span class="kp-meta">　' + esc(data.category || '') + '</span></div>';
      if (data.indicates) h += '<div class="kp-row"><b>指向</b>　' + esc(data.indicates) + '</div>';
      if (data.related) h += '<div class="kp-row"><b>说明</b>　' + esc(data.related) + '</div>';
      if (data.formulas) h += '<div class="kp-row"><b>常考虑方</b>　' + esc(data.formulas) + '</div>';
    } else if (type === 'formula') {
      h += '<div class="kp-title">' + esc(data.name) + '</div>';
      if (data.composition) h += '<div class="kp-row"><b>组成</b>　' + esc(data.composition) + '</div>';
      if (data.effect) h += '<div class="kp-row"><b>功用</b>　' + esc(data.effect) + '</div>';
      if (data.indications) h += '<div class="kp-row"><b>主治</b>　' + esc(data.indications) + '</div>';
      if (data.classic) h += '<div class="kp-row"><b>方解</b>　' + esc(data.classic) + '</div>';
      if (data.source) h += '<div class="kp-meta">来源：' + esc(data.source) + '</div>';
    } else if (type === 'western') {
      h += '<div class="kp-title">' + esc(data.name) + '<span class="kp-meta">　西医疾病</span></div>';
      if (data.brief) h += '<div class="kp-row">' + esc(data.brief) + '</div>';
    } else if (type === 'symptom') {
      h += '<div class="kp-title">' + esc(data.term) + '<span class="kp-meta">　症状</span></div>';
      if (data.meaning) h += '<div class="kp-row"><b>含义</b>　' + esc(data.meaning) + '</div>';
      if (data.related) h += '<div class="kp-row"><b>常见方向</b>　' + esc(data.related) + '</div>';
    } else if (type === 'drug') {
      h += '<div class="kp-title">' + esc(data.name) + '<span class="kp-meta">　西药' + (data.category ? ' · ' + esc(data.category) : '') + '</span></div>';
      if (data.alias) h += '<div class="kp-row"><b>别名/商品名</b>　' + esc(data.alias) + '</div>';
      if (data.usage) h += '<div class="kp-row"><b>用途</b>　' + esc(data.usage) + '</div>';
      if (data.note) h += '<div class="kp-row"><b>注意</b>　' + esc(data.note) + '</div>';
    } else if (type === 'lab') {
      h += '<div class="kp-title">' + esc(data.term) + '<span class="kp-meta">　' + esc(data.category || '') + '</span></div>';
      if (data.normal) h += '<div class="kp-row"><b>正常范围</b>　' + esc(data.normal) + '</div>';
      if (data.meaning) h += '<div class="kp-row"><b>临床意义</b>　' + esc(data.meaning) + '</div>';
    } else if (type === 'pair') {
      h += '<div class="kp-title">' + esc(data.a) + ' — ' + esc(data.b) + '<span class="kp-meta">　对药</span></div>';
      if (data.effect) h += '<div class="kp-row"><b>伍用功能</b>　' + esc(data.effect) + '</div>';
      if (data.indications) h += '<div class="kp-row"><b>主治</b>　' + esc(data.indications) + '</div>';
      if (data.usage) h += '<div class="kp-row"><b>常用量</b>　' + esc(data.usage) + '</div>';
      if (data.classic) h += '<div class="kp-row"><b>经验</b>　' + esc(data.classic) + '</div>';
      if (data.source) h += '<div class="kp-row"><b>出处</b>　' + esc(data.source) + '</div>';
    }
    return h;
  }

  function showPopRaw(anchorEl, innerHTML) {
    hidePop();
    popEl = document.createElement('div');
    popEl.className = 'kb-popover';
    popEl.innerHTML = innerHTML;
    document.body.appendChild(popEl);
    var r = anchorEl.getBoundingClientRect();
    var top = r.bottom + window.scrollY + 6;
    if (r.bottom + popEl.offsetHeight + 12 > window.innerHeight && r.top - popEl.offsetHeight - 6 > 0) {
      top = r.top + window.scrollY - popEl.offsetHeight - 6;
    }
    top = Math.max(window.scrollY + 8, top);
    var left = Math.max(8, Math.min(r.left + window.scrollX, window.innerWidth - 340));
    popEl.style.top = top + 'px';
    popEl.style.left = left + 'px';
    popEl.addEventListener('mouseenter', function () { clearTimeout(popHideTimer); });
    popEl.addEventListener('mouseleave', scheduleHidePop);
  }
  function openQuickKnowledgeEditor(type, data, parent, isNew) {
    if (type === 'syndrome' && parent) { type = 'disease'; data = parent; }
    var kbType = { disease: 'diseases', alias: 'diseases', syndrome: 'syndromes', sign: 'signs', formula: 'formulas', western: 'western', drug: 'drugs', lab: 'labs', symptom: 'symptoms', pair: 'pairs', herb: 'herbs' }[type];
    if (!kbType || !data) return;
    hidePop();
    var overlay = document.createElement('div');
    overlay.className = 'quick-editor-overlay';
    overlay.innerHTML = '<div class="quick-editor-modal"><div class="quick-editor-host"></div></div>';
    document.body.appendChild(overlay);
    overlay.addEventListener('click', function (e) { if (e.target === overlay) overlay.remove(); });
    var target = { host: overlay.querySelector('.quick-editor-host'), quick: true, overlay: overlay, quickNew: !!isNew };
    if (!isNew) {
      var key = normalizedEntryKey(kbType, data);
      customKB[kbType].forEach(function (x, i) {
        if (normalizedEntryKey(kbType, x) === key) target.customIdx = i;
      });
      if (target.customIdx === undefined) target.builtinName = entryKey(kbType, data);
    }
    renderCustomForm(kbType, data, target);
  }
  function addPopEdit(onEdit, label) {
    if (!popEl) return;
    var btn = document.createElement('button');
    btn.className = 'secondary small kp-edit';
    btn.textContent = label || '编辑此词条';
    btn.onclick = function (e) { e.stopPropagation(); onEdit(); };
    popEl.appendChild(btn);
  }
  function addPopFavorite(type, name, anchorEl) {
    if (!popEl || !type || !name) return;
    var btn = document.createElement('button');
    btn.className = 'secondary small kp-favorite';
    function refresh() {
      var favorite = isFavorite(type, name);
      btn.textContent = favorite ? '取消收藏' : '收藏词条';
      btn.classList.toggle('active', favorite);
      if (anchorEl) {
        anchorEl.classList.toggle('favorite-term', favorite);
        var chip = anchorEl.closest('.herb-chip');
        if (chip) chip.classList.toggle('favorite-term', favorite);
      }
      Array.prototype.forEach.call(document.querySelectorAll('[data-term]'), function (el) {
        el.classList.toggle('favorite-term', isFavoriteTerm(el.dataset.term));
      });
    }
    btn.onclick = function (e) {
      e.stopPropagation();
      toggleFavorite(type, name);
      refresh();
    };
    refresh();
    popEl.appendChild(btn);
  }
  function showPop(anchorEl, term) {
    var entry = buildTermIndex()[term];
    if (!entry) return;
    if (entry.type === 'herb') { showHerbPop(anchorEl, entry.data.name); return; }
    showPopRaw(anchorEl, '<div class="kp-term">' + esc(term) + '</div>' +
      popContent(entry.type, entry.data, entry.parent));
    var favorite = favoriteEntryInfo(entry);
    if (favorite) addPopFavorite(favorite.type, favorite.name, anchorEl);
    addPopEdit(function () { openQuickKnowledgeEditor(entry.type, entry.data, entry.parent, false); },
      entry.type === 'syndrome' && entry.parent ? '编辑所属疾病与证型' : '编辑此词条');
  }
  // 单味药悬浮说明
  function showHerbPop(anchorEl, name) {
    var h = findHerb(name);
    if (!h) {
      showPopRaw(anchorEl, '<div class="kp-title">' + esc(name) + '</div>' +
        '<div class="kp-row">知识库暂无该药，可直接补充性味、功效与常用量。</div>');
      addPopEdit(function () { openQuickKnowledgeEditor('herb', { name: name, py: toPy(name) || '' }, null, true); }, '添加此药到知识库');
      return;
    }
    showPopRaw(anchorEl,
      '<div class="kp-title">' + esc(h.name) +
      (h.dosage ? ' <span class="kp-meta">常用 ' + esc(h.dosage) + '</span>' : '') + '</div>' +
      (h.parent ? '<div class="kp-meta">母药：' + esc(h.parent) + (h.processing ? ' · ' + esc(h.processing) : '') + '</div>' : '') +
      (h.nature ? '<div class="kp-row"><b>性味归经</b>　' + esc(h.nature) + '</div>' : '') +
      (h.effect ? '<div class="kp-row"><b>功效</b>　' + esc(h.effect) + '</div>' : '') +
      (h.usage ? '<div class="kp-row"><b>用法用量</b>　' + esc(h.usage) + '</div>' : '') +
      (h.caution ? '<div class="kp-row"><b>使用注意</b>　' + esc(h.caution) + '</div>' : '') +
      (h.classic ? '<div class="kp-row"><b>说明</b>　' + esc(h.classic) + '</div>' : '') +
      (h.source ? '<div class="kp-meta">来源：' + esc(h.source) + '</div>' : ''));
    addPopFavorite('herbs', h.name, anchorEl);
    addPopEdit(function () { openQuickKnowledgeEditor('herb', h, null, false); });
  }
  // 治法 → 对应证型 反查
  var TREAT_INDEX = null;
  function buildTreatIndex() {
    if (TREAT_INDEX) return TREAT_INDEX;
    TREAT_INDEX = {};
    allDiseaseEntries().forEach(function (d) {
      (d.syndromes || []).forEach(function (s) {
        if (!s.treatment) return;
        (TREAT_INDEX[s.treatment] = TREAT_INDEX[s.treatment] || []).push({ syn: s, disease: d });
      });
    });
    allIndependentSyndromes().forEach(function (s) {
      if (!s.treatment) return;
      (TREAT_INDEX[s.treatment] = TREAT_INDEX[s.treatment] || []).push({ syn: s, disease: { name: s.cat || '证型' } });
    });
    return TREAT_INDEX;
  }
  function showTreatPop(anchorEl, treatment) {
    var list = buildTreatIndex()[treatment] || [];
    if (!list.length) return;
    var h = '<div class="kp-title">' + esc(treatment) + '</div>' +
      '<div class="kp-meta">该治法对应的常见证型：</div>';
    list.slice(0, 4).forEach(function (it) {
      h += '<div class="kp-syn"><b>' + esc(it.syn.name) + '</b>（' + esc(it.disease.name) + '）<br>' +
        esc(it.syn.symptoms || '') +
        '<div class="kp-meta">舌脉：' + esc([it.syn.tongue, it.syn.pulse].filter(Boolean).join('，')) +
        '　方：' + esc(it.syn.formulas || '') + '</div></div>';
    });
    showPopRaw(anchorEl, h);
  }
  function scheduleHidePop() {
    clearTimeout(popHideTimer);
    popHideTimer = setTimeout(hidePop, 250);
  }
  function hidePop() {
    clearTimeout(popHideTimer);
    if (popEl) { popEl.remove(); popEl = null; }
  }
  // ---------- 页面内弹窗（替代原生 prompt/confirm/alert，避免在部分浏览器中卡死页面） ----------
  function uiModal(opts) {
    var ov = document.createElement('div');
    ov.className = 'ui-modal-overlay';
    ov.innerHTML = '<div class="ui-modal">' +
      (opts.title ? '<div class="ui-modal-title">' + opts.title + '</div>' : '') +
      (opts.body ? '<div class="ui-modal-body">' + opts.body + '</div>' : '') +
      (opts.input !== undefined ? '<input class="ui-modal-input" id="uiModalInput" value="' + esc(opts.input) + '" autocomplete="off">' : '') +
      '<div class="ui-modal-btns">' +
      (opts.hideCancel ? '' : '<button class="secondary" id="uiModalCancel">取消</button>') +
      '<button id="uiModalOk"' + (opts.danger ? ' class="danger"' : '') + '>' + esc(opts.okText || '确定') + '</button></div></div>';
    document.body.appendChild(ov);
    var input = ov.querySelector('#uiModalInput');
    if (input) input.focus();
    function close() { ov.remove(); }
    var cancelBtn = ov.querySelector('#uiModalCancel');
    if (cancelBtn) cancelBtn.onclick = close;
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    ov.querySelector('#uiModalOk').onclick = function () {
      var val = input ? input.value : true;
      close();
      if (opts.onOk) opts.onOk(val);
    };
    if (input) input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); ov.querySelector('#uiModalOk').click(); }
    });
  }
  function uiConfirm(msg, onOk, okText) {
    uiModal({ body: esc(msg), okText: okText || '确定删除', danger: true, onOk: onOk });
  }
  function uiPrompt(msg, def, onOk) {
    uiModal({ body: esc(msg), input: def || '', okText: '确定', onOk: function (v) {
      v = (v || '').trim();
      if (v) onOk(v);
    } });
  }
  function uiAlert(msg) {
    uiModal({ body: esc(msg).replace(/\n/g, '<br>'), okText: '知道了', hideCancel: true });
  }
  var toastTimer = null;
  function toast(msg) {
    var t = document.getElementById('uiToast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'uiToast';
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }

  document.addEventListener('click', function (e) {
    if (!popEl || popEl.contains(e.target)) return;
    var t = e.target;
    if (t.classList && (t.classList.contains('term-chip') || t.classList.contains('rec-chip') || t.classList.contains('hc-name') || t.classList.contains('hc-usage') || t.classList.contains('pair-chip') || t.classList.contains('usage-opt'))) return;
    hidePop();
  });

  // ---------- 页面骨架 ----------
  var app = document.getElementById('app');
  var headerTitle = document.getElementById('headerTitle');
  var saveStatus = document.getElementById('saveStatus');
  var backBtn = document.getElementById('backBtn');
  var navHome = document.getElementById('navHome');
  var navKB = document.getElementById('navKB');
  var navArchive = document.getElementById('navArchive');
  var navData = document.getElementById('navData');

  function setHeader(title, showBack, backTarget) {
    headerTitle.textContent = title;
    backBtn.classList.toggle('hidden', !showBack);
    backBtn.onclick = showBack ? function () { location.hash = backTarget; } : null;
    var h = location.hash || '#/';
    navHome.classList.toggle('active', ['#/kb', '#/data', '#/archive'].every(function (prefix) { return h.indexOf(prefix) !== 0; }));
    navKB.classList.toggle('active', h.indexOf('#/kb') === 0);
    navArchive.classList.toggle('active', h.indexOf('#/archive') === 0);
    navData.classList.toggle('active', h.indexOf('#/data') === 0);
  }
  function setStatus(s) { saveStatus.textContent = s; }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function now() {
    var t = new Date();
    return pad(t.getHours()) + ':' + pad(t.getMinutes()) + ':' + pad(t.getSeconds());
  }

  function rememberArchivePosition() {
    if ((location.hash || '').indexOf('#/archive') === 0) {
      archiveNavigation.scroll = window.scrollY;
      archiveNavigation.restore = true;
    }
  }
  navHome.onclick = function () { rememberArchivePosition(); location.hash = '#/'; };
  navKB.onclick = function () { rememberArchivePosition(); location.hash = '#/kb'; };
  navArchive.onclick = function () {
    var scroll = archiveNavigation.scroll;
    location.hash = '#/archive';
    if (scroll > 0) setTimeout(function () { window.scrollTo(0, scroll); }, 120);
  };
  navData.onclick = function () { rememberArchivePosition(); location.hash = '#/data'; };

  function refreshDynamicAges() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-dynamic-age]'), function (el) {
      var p = findPatient(el.dataset.dynamicAge);
      if (!p) return;
      var age = displayAge(p);
      if (el.tagName === 'INPUT') {
        if (document.activeElement !== el) el.value = age;
      } else el.textContent = age === '' ? '' : (p.birthDateApprox ? '约' : '') + age + '岁';
    });
  }
  setInterval(refreshDynamicAges, 60000);
  window.addEventListener('focus', refreshDynamicAges);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) refreshDynamicAges(); });

  // ---------- 视图：患者列表 ----------
  // ---------- 视图：患者列表（分组文件夹系统） ----------
  var collapsedGroups = {};   // 折叠状态（会话内记住）
  var manageMode = false;     // 多选管理模式
  var checkedPatients = {};   // 勾选项
  var creatingInGroup = null; // 正在哪个组里新建患者（null 表示无）
  var creatingViaTop = false; // 新建表单是否从顶部「新建患者」按钮弹出（直接建到未分组）

  function renderPatientList() {
    setHeader('跟诊病例', false);
    setStatus('');
    app.innerHTML =
      '<div class="container">' +
      '  <div class="toolbar patient-toolbar">' +
      '    <input type="search" id="patientSearch" placeholder="搜索患者姓名 / 诊断 / 证型">' +
      '    <div class="patient-actions">' +
      '      <button class="secondary" id="newPatientBtn">＋新建患者</button>' +
      '      <button class="secondary" id="newGroupBtn">＋新建分组</button>' +
      '      <button class="secondary" id="manageBtn">多选</button>' +
      '    </div>' +
      '  </div>' +
      '  <div id="topCreator"></div>' +
      '  <div id="groupArea"></div>' +
      '  <div id="manageBar"></div>' +
      '</div>';

    var patientSearch = document.getElementById('patientSearch');
    patientSearch.addEventListener('input', renderGroups);

    document.getElementById('newPatientBtn').onclick = function () {
      if (creatingInGroup === '' && creatingViaTop) {
        creatingInGroup = null;
      } else {
        creatingInGroup = '';
        creatingViaTop = true;
      }
      renderGroups();
    };

    document.getElementById('newGroupBtn').onclick = function () {
      uiPrompt('新分组名称（如：脾胃病组）：', '', function (name) {
        if (groupRegistry.indexOf(name) < 0) { groupRegistry.push(name); persistGroups(); }
        collapsedGroups[name] = false;
        renderGroups();
      });
    };
    document.getElementById('manageBtn').onclick = function () {
      manageMode = !manageMode;
      checkedPatients = {};
      document.getElementById('manageBtn').classList.toggle('active', manageMode);
      renderGroups();
      renderManageBar();
    };

    renderGroups();
    renderManageBar();
  }

  // ---------- 视图：数据备份与迁移 ----------
  function renderData() {
    setHeader('数据备份与迁移', true, '#/');
    setStatus('');
    app.innerHTML =
      '<div class="container">' +
      '<div class="card"><h2>数据备份与迁移</h2>' +
      '<p class="hint">数据（含分组和知识收藏）保存在本浏览器中。换设备或换浏览器前，请先「导出数据」，在新设备上「导入数据」。建议定期导出备份。</p>' +
      '<div class="data-row mt16">' +
      '<button class="secondary" id="exportBtn">导出数据</button>' +
      '<button class="secondary" id="importBtn">导入数据</button>' +
      '<button class="secondary" id="integrationSettingsBtn">自动云同步</button>' +
      '<input type="file" id="importFile" accept=".json,application/json" class="hidden">' +
      '</div></div></div>';
    document.getElementById('exportBtn').onclick = exportData;
    document.getElementById('integrationSettingsBtn').onclick = function () {
      if (window.TCMFeatures) window.TCMFeatures.openSettings();
    };
    document.getElementById('importBtn').onclick = function () {
      document.getElementById('importFile').click();
    };
    document.getElementById('importFile').onchange = importData;
  }

  // 患者行
  function patientRow(p) {
    var visits = sortedVisits(p);
    var last = visits[0];
    var diagnoses = last ? diagnosisList(last).join(' · ') : '';
    var chief = last ? chiefComplaint(last) : '';
    var age = displayAge(p);
    var groupsTxt = patientFolders(p).join('、');
    return '<div class="list-item" data-pid="' + p.id + '">' +
      (manageMode ? '<input type="checkbox" class="row-check" data-pid="' + p.id + '"' + (checkedPatients[p.id] ? ' checked' : '') + '>' : '') +
      '<div class="row1"><span class="name">' + esc(p.name) +
      ((p.gender || age !== '') ? ' <span class="hint">' + esc(p.gender || '') +
        (age !== '' ? (p.gender ? ' · ' : '') + '<span data-dynamic-age="' + p.id + '">' + esc((p.birthDateApprox ? '约' : '') + age + '岁') + '</span>' : '') + '</span>' : '') +
      (groupsTxt ? ' <span class="hint">📁' + esc(groupsTxt) + '</span>' : '') +
      '</span><span class="date">' + p.visits.length + ' 次就诊' +
      '<span class="row-del" data-pid="' + p.id + '" title="删除该患者">×</span></span></div>' +
      '<div class="sub"><b>诊断/证型：</b>' + esc(diagnoses || '—') + '</div>' +
      (chief ? '<div class="sub patient-chief"><b>主诉：</b>' + esc(chief) + '</div>' : '') + '</div>';
  }

  function bindPatientRows(box) {
    Array.prototype.forEach.call(box.querySelectorAll('.list-item'), function (el) {
      el.onclick = function (e) {
        if (e.target.classList && (e.target.classList.contains('row-del') || e.target.classList.contains('row-check'))) return;
        location.hash = '#/patient/' + el.dataset.pid;
      };
    });
    Array.prototype.forEach.call(box.querySelectorAll('.row-del'), function (el) {
      el.onclick = function (e) {
        e.stopPropagation();
        var p = findPatient(el.dataset.pid);
        if (!p) return;
        uiConfirm('删除患者「' + p.name + '」及其全部 ' + p.visits.length + ' 条就诊记录？删除后无法恢复！', function () {
          patients = patients.filter(function (x) { return x.id !== p.id; });
          persist();
          renderGroups();
        });
      };
    });
    Array.prototype.forEach.call(box.querySelectorAll('.row-check'), function (el) {
      el.onchange = function () {
        if (el.checked) checkedPatients[el.dataset.pid] = 1;
        else delete checkedPatients[el.dataset.pid];
        renderManageBar();
      };
    });
  }

  // 组内新建患者（姓名+性别+年龄一次建上，性别年龄可不填；含同人检测）
  function groupCreatorHTML(g) {
    if (creatingInGroup !== g) return '';
    return '<div class="group-create">' +
      '<div class="gc-row">' +
      '<input id="gcInput" placeholder="患者姓名（必填）" autocomplete="off">' +
      '<select id="gcGender"><option value="">性别</option><option>男</option><option>女</option></select>' +
      '<input id="gcAge" placeholder="年龄" inputmode="numeric">' +
      '</div>' +
      '<div id="gcMatch"></div>' +
      '<div class="gc-btns">' +
      '<button class="small" id="gcSaveGo">确认创建并记录</button>' +
      '<button class="small secondary" id="gcSaveOnly">仅创建</button>' +
      '<button class="small secondary" id="gcCancel">取消</button>' +
      '</div></div>';
  }
  function bindGroupCreator(g) {
    var input = document.getElementById('gcInput');
    if (!input) return;
    var match = document.getElementById('gcMatch');
    input.focus();
    function readForm() {
      return {
        name: input.value.trim(),
        gender: document.getElementById('gcGender').value,
        age: document.getElementById('gcAge').value.trim()
      };
    }
    function createPatient(f) {
      var p = { id: uid(), name: f.name, gender: f.gender, age: f.age, note: '', folders: g ? [g] : [], visits: [] };
      ensureApproximateBirthDate(p);
      patients.push(p);
      persist();
      return p;
    }
    input.addEventListener('input', function () {
      var q = input.value.trim();
      if (!q) { match.innerHTML = ''; return; }
      var matched = patients.filter(function (p) { return p.name.indexOf(q) >= 0; });
      var h = '';
      matched.forEach(function (p) {
        var inGroup = patientFolders(p).indexOf(g) >= 0;
        var age = displayAge(p);
        var info = [p.gender, age !== '' ? age + '岁' : '', p.note].filter(Boolean).join(' · ');
        h += '<div class="match-item" data-pid="' + p.id + '">' + esc(p.name) +
          (info ? ' <span class="match-info">' + esc(info) + '</span>' : '') +
          '<div class="sub">已有 ' + p.visits.length + ' 次就诊' +
          (g ? (inGroup ? '（已在本组）' : '（加入本组）') : '') + ' → 为其新建就诊</div></div>';
      });
      match.innerHTML = h ? '<div class="match-box">' + h + '</div>' : '';
      Array.prototype.forEach.call(match.querySelectorAll('.match-item'), function (el) {
        el.onclick = function () {
          var p = findPatient(el.dataset.pid);
          if (!p) return;
          if (g) addToGroup(p, g);
          persist();
          creatingInGroup = null;
          creatingViaTop = false;
          createVisitAndGo(p);
        };
      });
    });
    document.getElementById('gcSaveGo').onclick = function () {
      var f = readForm();
      if (!f.name) { toast('请先填写患者姓名'); return; }
      var p = createPatient(f);
      creatingInGroup = null;
      creatingViaTop = false;
      createVisitAndGo(p);
    };
    document.getElementById('gcSaveOnly').onclick = function () {
      var f = readForm();
      if (!f.name) { toast('请先填写患者姓名'); return; }
      createPatient(f);
      creatingInGroup = null;
      creatingViaTop = false;
      renderGroups();
    };
    document.getElementById('gcCancel').onclick = function () {
      creatingInGroup = null;
      creatingViaTop = false;
      renderGroups();
    };
  }

  function renderGroups() {
    var q = (document.getElementById('patientSearch') || {}).value;
    q = (q || '').trim().toLowerCase();
    var groups = allGroups();
    var area = document.getElementById('groupArea');
    if (!area) return;

    var searching = !!q;
    function matchPatient(p) {
      if (!searching) return true;
      if (p.name.toLowerCase().indexOf(q) >= 0) return true;
      return p.visits.some(function (v) {
        return (v.tcmDiagnosis + ' ' + v.syndrome + ' ' + v.westernDiagnosis + ' ' + (v.condition || '')).toLowerCase().indexOf(q) >= 0;
      });
    }

    var h = '';
    var sections = groups.concat(['']); // '' = 未分组
    sections.forEach(function (g) {
      var members = patients.filter(function (p) {
        return g ? patientFolders(p).indexOf(g) >= 0 : patientFolders(p).length === 0;
      }).filter(matchPatient);
      members.sort(function (a, b) {
        var la = sortedVisits(a)[0], lb = sortedVisits(b)[0];
        return (lb ? lb.updatedAt : 0) - (la ? la.updatedAt : 0);
      });
      if (searching && !members.length) return; // 搜索时隐藏空组
      if (!g && !members.length && groups.length) return; // 有组时未分组为空则不显示
      var collapsed = !searching && collapsedGroups[g];
      var title = g ? '📁 ' + g : '未分组';
      h += '<div class="folder-sec">' +
        '<div class="folder-head" data-g="' + esc(g) + '">' +
        '<span class="fh-arrow">' + (collapsed ? '▸' : '▾') + '</span><span class="fh-name">' + esc(title) + '</span>' +
        '<span class="fh-count">' + members.length + '</span>' +
        '<span class="fh-add" data-g="' + esc(g) + '">新建患者</span>' +
        (g ? '<span class="fh-del" data-g="' + esc(g) + '" title="删除该组">×</span>' : '') +
        '</div>';
      if (!g && creatingViaTop) {
        // 顶部「新建患者」弹出的表单挂在工具栏下方（见 topCreator），此处不重复渲染
      } else {
        h += groupCreatorHTML(g);
      }
      if (!collapsed) {
        h += '<div class="folder-body">';
        h += members.map(patientRow).join('') || '<div class="empty" style="padding:16px">暂无患者</div>';
        h += '</div>';
      }
      h += '</div>';
    });
    if (!groups.length && !patients.length) {
      h = '<div class="empty">还没有患者。点上方「＋新建患者」直接登记，或点「＋新建分组」先建组再登记。</div>' +
        '<div class="folder-sec"><div class="folder-head" data-g=""><span class="fh-arrow">▾</span><span class="fh-name">未分组</span><span class="fh-add" data-g="">新建患者</span></div>' +
        (creatingViaTop ? '' : groupCreatorHTML('')) +
        '<div class="folder-body"></div></div>';
    }
    area.innerHTML = h;

    // 顶部「新建患者」按钮弹出的表单（直接建到未分组）
    var topBox = document.getElementById('topCreator');
    if (topBox) {
      topBox.innerHTML = (creatingViaTop && creatingInGroup !== null) ? groupCreatorHTML(creatingInGroup) : '';
    }

    Array.prototype.forEach.call(area.querySelectorAll('.folder-head'), function (el) {
      el.onclick = function (e) {
        if (e.target.classList && (e.target.classList.contains('fh-add') || e.target.classList.contains('fh-del'))) return;
        var g = el.dataset.g;
        collapsedGroups[g] = !collapsedGroups[g];
        renderGroups();
      };
    });
    Array.prototype.forEach.call(area.querySelectorAll('.fh-add'), function (el) {
      el.onclick = function (e) {
        e.stopPropagation();
        var g = el.dataset.g;
        creatingViaTop = false;
        creatingInGroup = creatingInGroup === g ? null : g;
        if (creatingInGroup !== null) collapsedGroups[g] = false;
        renderGroups();
      };
    });
    Array.prototype.forEach.call(area.querySelectorAll('.fh-del'), function (el) {
      el.onclick = function (e) {
        e.stopPropagation();
        var g = el.dataset.g;
        uiConfirm('删除分组「' + g + '」？组内患者的病例不删除，会回到「未分组」。', function () {
          groupRegistry = groupRegistry.filter(function (x) { return x !== g; });
          patients.forEach(function (p) { removeFromGroup(p, g); });
          persistGroups();
          persist();
          renderGroups();
        });
      };
    });
    bindPatientRows(area);
    if (creatingInGroup !== null) bindGroupCreator(creatingInGroup);
  }

  function renderManageBar() {
    var bar = document.getElementById('manageBar');
    if (!bar) return;
    if (!manageMode) { bar.innerHTML = ''; return; }
    var count = Object.keys(checkedPatients).length;
    var groups = allGroups();
    bar.innerHTML = '<div class="manage-bar">已选 <b>' + count + '</b> 人　' +
      '<select id="moveTarget"><option value="">选择分组…</option>' +
      groups.map(function (g) { return '<option>' + esc(g) + '</option>'; }).join('') + '</select>' +
      '<button class="small" id="moveBtn">移动到该组</button>' +
      '<button class="small secondary" id="alsoAddBtn">同时加入该组</button>' +
      '<button class="small secondary" id="ungroupBtn">移出所有组</button></div>';
    if (!count) {
      ['moveBtn', 'alsoAddBtn', 'ungroupBtn'].forEach(function (id) {
        document.getElementById(id).disabled = true;
      });
      return;
    }
    function checkedList() {
      return patients.filter(function (p) { return checkedPatients[p.id]; });
    }
    document.getElementById('moveBtn').onclick = function () {
      var t = document.getElementById('moveTarget').value;
      if (!t) { toast('先选一个目标分组'); return; }
      checkedList().forEach(function (p) { p.folders = [t]; });
      persist();
      checkedPatients = {};
      renderGroups();
      renderManageBar();
    };
    document.getElementById('alsoAddBtn').onclick = function () {
      var t = document.getElementById('moveTarget').value;
      if (!t) { toast('先选一个目标分组'); return; }
      checkedList().forEach(function (p) { addToGroup(p, t); });
      persist();
      checkedPatients = {};
      renderGroups();
      renderManageBar();
    };
    document.getElementById('ungroupBtn').onclick = function () {
      checkedList().forEach(function (p) { p.folders = []; });
      persist();
      checkedPatients = {};
      renderGroups();
      renderManageBar();
    };
  }

  function createVisitAndGo(p) {
    if (!p) return;
    var v = newVisit();
    p.visits.push(v);
    persist();
    location.hash = '#/visit/' + p.id + '/' + v.id;
    route(); // 兜底：防止个别浏览器 hashchange 不及时
  }
  // ---------- 视图：患者详情 ----------
  function renderPatient(pid) {
    var p = findPatient(pid);
    if (!p) { location.hash = '#/'; return; }
    setHeader(p.name, true, '#/');
    setStatus('');

    // 现有分组列表（供 datalist 联想）
    var folderSet = allGroups();

    var visits = sortedVisits(p);
    var age = displayAge(p);
    app.innerHTML =
      '<div class="container">' +
      '<div class="card patient-info-card"><div class="patient-info-grid">' +
      '<div class="field patient-name-field"><label>姓名</label><input data-pfield="name" value="' + esc(p.name) + '"></div>' +
      '<div class="field patient-gender-field"><label>性别</label><select data-pfield="gender">' +
      '<option value=""></option>' +
      '<option' + (p.gender === '男' ? ' selected' : '') + '>男</option>' +
      '<option' + (p.gender === '女' ? ' selected' : '') + '>女</option></select></div>' +
      '<div class="field patient-birth-field"><label>出生日期' + (p.birthDateApprox ? '（估算）' : '') + '</label>' +
      '<div class="birth-date-row"><input type="text" id="patientBirthDate" data-pfield="birthDate" value="' + esc(p.birthDate || '') + '" placeholder="YYYY-MM-DD" inputmode="numeric" autocomplete="off">' +
      '<button type="button" class="secondary small" id="birthPickerBtn">日历</button></div>' +
      '<input type="date" id="birthDatePicker" class="hidden" value="' + esc(normalizeBirthDate(p.birthDate)) + '" aria-label="选择出生日期"></div>' +
      '<div class="field patient-age-field"><label>年龄</label>' +
      '<input id="patientAge" data-pfield="age" data-dynamic-age="' + p.id + '" inputmode="numeric" value="' + esc(age) + '"></div>' +
      '<div class="field patient-address-field"><label>单位 / 住址</label><input data-pfield="address" value="' + esc(p.address || '') + '"></div>' +
      '<div class="field patient-note-field"><label>备注</label><input data-pfield="note" value="' + esc(p.note) + '"></div>' +
      '<div class="field patient-group-field"><label>分组</label>' +
      '<div class="multi" id="folderChips"></div>' +
      '<input id="folderInput" list="folderList" placeholder="分组" autocomplete="off">' +
      '<datalist id="folderList">' + folderSet.map(function (f) { return '<option value="' + esc(f) + '">'; }).join('') + '</datalist></div>' +
      '</div></div>' +
      '<div class="toolbar"><button id="newVisitBtn">＋ 新建就诊记录</button></div>' +
      '<div id="visitList"></div>' +
      '<div class="patient-danger"><button class="danger small" id="delPatientBtn">删除该患者及全部就诊记录</button></div>' +
      '</div>';

    var vh = '';
    if (!visits.length) vh = '<div class="empty">还没有就诊记录</div>';
    visits.forEach(function (v) {
      var diagnoses = diagnosisList(v).join(' · ');
      var chief = chiefComplaint(v);
      vh += '<div class="list-item" data-vid="' + v.id + '">' +
        '<div class="row1"><span class="name">' + esc(v.visitDate || '未填日期') + '</span>' +
        '<span class="row-del" data-vid="' + v.id + '" title="删除这条就诊">×</span></div>' +
        '<div class="sub visit-age-label">就诊时年龄：' + esc(visitAgeText(p, v)) + '</div>' +
        '<div class="sub">' + esc(diagnoses || '—') + '</div>' +
        (chief ? '<div class="sub patient-chief">主诉：' + esc(chief) + '</div>' : '') + '</div>';
    });
    document.getElementById('visitList').innerHTML = vh;
    Array.prototype.forEach.call(document.querySelectorAll('#visitList .list-item'), function (el) {
      el.onclick = function () { location.hash = '#/visit/' + p.id + '/' + el.dataset.vid; };
    });
    Array.prototype.forEach.call(document.querySelectorAll('#visitList .row-del'), function (el) {
      el.onclick = function (e) {
        e.stopPropagation();
        var vv = findVisit(p, el.dataset.vid);
        if (!vv) return;
        uiConfirm('删除 ' + (vv.visitDate || '') + ' 这条就诊记录？删除后无法恢复！', function () {
          p.visits = p.visits.filter(function (x) { return x.id !== vv.id; });
          persist();
          renderPatient(pid);
        });
      };
    });

    Array.prototype.forEach.call(app.querySelectorAll('[data-pfield]'), function (el) {
      el.addEventListener('input', function () {
        p[el.dataset.pfield] = el.value;
        if (el.dataset.pfield === 'birthDate') {
          var normalized = normalizeBirthDate(el.value);
          p.birthDate = normalized || el.value.trim();
          p.birthDateApprox = false;
          if (normalized && el.value !== normalized) el.value = normalized;
          document.getElementById('patientAge').value = displayAge(p);
          document.getElementById('birthDatePicker').value = normalized;
        } else if (el.dataset.pfield === 'age' && setBirthYearFromAge(p, el.value)) {
          p.age = String(parseInt(el.value, 10));
          el.value = displayAge(p);
          document.getElementById('patientBirthDate').value = p.birthDate;
          document.getElementById('birthDatePicker').value = p.birthDate;
        }
        persist();
        headerTitle.textContent = p.name;
        setStatus('已保存 ' + now());
      });
    });
    var birthDatePicker = document.getElementById('birthDatePicker');
    document.getElementById('birthPickerBtn').onclick = function () {
      try {
        if (birthDatePicker.showPicker) birthDatePicker.showPicker();
        else birthDatePicker.click();
      } catch (_) { birthDatePicker.click(); }
    };
    birthDatePicker.addEventListener('input', function () {
      var text = document.getElementById('patientBirthDate');
      text.value = birthDatePicker.value;
      text.dispatchEvent(new Event('input', { bubbles: true }));
    });

    // 分组 chips 编辑
    function renderFolderChips() {
      var box = document.getElementById('folderChips');
      var fs = patientFolders(p);
      box.innerHTML = fs.map(function (f, i) {
        return '<span class="multi-chip">' + esc(f) + '<span class="mc-del" data-i="' + i + '">×</span></span>';
      }).join('');
      Array.prototype.forEach.call(box.querySelectorAll('.mc-del'), function (el) {
        el.onclick = function () {
          removeFromGroup(p, fs[Number(el.dataset.i)]);
          persist();
          renderFolderChips();
        };
      });
    }
    renderFolderChips();
    var folderInput = document.getElementById('folderInput');
    folderInput.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      var g = folderInput.value.trim();
      if (!g) return;
      e.preventDefault();
      if (groupRegistry.indexOf(g) < 0) { groupRegistry.push(g); persistGroups(); }
      addToGroup(p, g);
      persist();
      folderInput.value = '';
      renderFolderChips();
    });

    document.getElementById('newVisitBtn').onclick = function () { createVisitAndGo(p); };
    document.getElementById('delPatientBtn').onclick = function () {
      uiConfirm('确定删除患者「' + p.name + '」及其全部 ' + p.visits.length + ' 条就诊记录吗？删除后无法恢复！', function () {
        patients = patients.filter(function (x) { return x.id !== p.id; });
        persist();
        location.hash = '#/';
      });
    };
  }

  // ---------- 中药查找与用法 ----------
  var HERB_PREFIX = '炙煅生焦炒酒姜制盐蜜怀川法熟';
  function findHerb(name) {
    var all = allHerbEntries();
    for (var i = 0; i < all.length; i++) if (all[i].name === name) return all[i];
    for (var j = 0; j < 2; j++) {
      if (name.length > 1 && HERB_PREFIX.indexOf(name[0]) >= 0) {
        name = name.slice(1);
        for (var k = 0; k < all.length; k++) if (all[k].name === name) return all[k];
      }
    }
    return null;
  }
  // 《中国药典》煎服法补充表（effect 中未标注但需特殊煎法的药）
  var USAGE_EXTRA = {
    '大黄': '后下', '番泻叶': '泡服', '肉桂': '后下', '芒硝': '冲服',
    '水牛角': '先煎', '鹿角胶': '烊化', '龟甲胶': '烊化', '朱砂': '冲服',
    '青黛': '冲服', '饴糖': '烊化', '蜂蜜': '冲服', '琥珀': '冲服',
    '羚羊角': '另煎', '雷丸': '入丸散', '鹤虱': '入丸散', '甘遂': '入丸散',
    '京大戟': '入丸散', '芫花': '入丸散', '千金子': '入丸散'
  };
  function herbUsage(name) {
    var h = findHerb(name);
    var base = h ? h.name : name;
    if (USAGE_EXTRA[base]) return USAGE_EXTRA[base];
    if (!h || !h.effect) return '';
    var m = h.effect.match(/（([^（）]{1,14})）/);
    if (!m) return '';
    var t = m[1];
    var keys = ['先煎', '后下', '包煎', '烊化', '另煎', '冲服', '泡服', '入丸散', '研末'];
    for (var i = 0; i < keys.length; i++) if (t.indexOf(keys[i]) >= 0) return keys[i];
    return '';
  }
  function parseComposition(comp) {
    // "柴胡12g 黄芩9g 大枣4枚" → [{name,dose}]
    return (comp || '').split(/\s+/).filter(Boolean).map(function (tok) {
      var m = tok.match(/^([^\d（(]+?)([\d\.]+.*)$/);
      var name, dose;
      if (m) { name = m[1]; dose = m[2]; }
      else if (/适量$/.test(tok)) { name = tok.slice(0, -2); dose = '适量'; }
      else { name = tok; dose = (findHerb(tok) || {}).dosage || ''; }
      return { name: name, dose: dose, usage: herbUsage(name) };
    }).filter(function (h) { return h.name; });
  }
  var USAGE_OPTIONS = ['', '先煎', '后下', '包煎', '烊化', '冲服', '另煎', '捣碎'];

  // ---------- 视图：就诊编辑 ----------
  function renderVisitEditor(pid, vid) {
    var p = findPatient(pid);
    if (!p) { location.hash = '#/'; return; }
    var v = findVisit(p, vid);
    if (!v) { location.hash = '#/patient/' + pid; return; }
    v.herbs = Array.isArray(v.herbs) ? v.herbs : [];

    setHeader(p.name + ' · ' + (v.visitDate || '就诊记录'), true, '#/patient/' + pid);

    var others = sortedVisits(p).filter(function (x) { return x.id !== vid; });
    var historyHTML = '';
    if (others.length) {
      historyHTML = '<div id="historyOverlay" class="history-overlay hidden">' +
        '<aside class="history-drawer"><div class="history-head"><div><b>往期就诊</b><div class="hint">展开查看，可将整次记录引入当前就诊</div></div>' +
        '<button class="secondary small" id="closeHistoryBtn">关闭</button></div>' +
        others.map(function (o) {
          var diagnoses = diagnosisList(o).join('、');
          var herbs = (o.herbs || []).map(function (h) { return h.name + (h.dose ? h.dose + 'g' : ''); }).join('、');
          return '<details class="history-item"><summary><span>' + esc(o.visitDate || '未填日期') + '</span><small>' + esc(diagnoses || chiefComplaint(o) || '本次未填诊断') + '</small></summary>' +
            '<div class="history-detail">' + (diagnoses ? '<p><b>诊断/证型：</b>' + esc(diagnoses) + '</p>' : '') +
            (o.condition ? '<p><b>病情：</b><br>' + esc(o.condition).replace(/\n/g, '<br>') + '</p>' : '') +
            (o.treatment ? '<p><b>治法：</b>' + esc(o.treatment) + '</p>' : '') +
            (herbs ? '<p><b>方药：</b>' + esc(herbs) + '</p>' : '') +
            (o.prescriptionNote ? '<p><b>方名/加减：</b>' + esc(o.prescriptionNote) + '</p>' : '') +
            '<div class="data-row"><button class="small" data-history-import="' + o.id + '">引入此次记录</button>' +
            '<button class="secondary small" data-history-open="' + o.id + '">打开原记录</button></div></div></details>';
        }).join('') + '</aside></div>';
    }

    // 病情记录模板（固定行，不可删除，月经史位于既往史与四诊之间）
    if (!v.condition) {
      v.condition = conditionTemplate(v.menstrualHistory);
      persist();
    }
    v.menstrualHistory = v.menstrualHistory || '';
    v.noteImages = Array.isArray(v.noteImages) ? v.noteImages : [];
    var herbEditMode = false;

    app.innerHTML =
      '<div class="container">' +

      '<div class="card card-slim"><span class="slim-label">就诊日期</span>' +
      '<input type="date" data-field="visitDate" class="date-slim" value="' + esc(v.visitDate) + '">' +
      '<span class="visit-age-badge" id="visitAgeLabel">就诊时 ' + esc(visitAgeText(p, v)) + '</span>' +
      (others.length ? '<button class="secondary small history-open-btn" id="openHistoryBtn">往期就诊（' + others.length + '）</button>' : '') + '</div>' +

      '<div class="card"><h2>病情记录</h2>' +
      '<div class="field condition-wrap"><pre id="conditionHighlight" class="condition-highlight" aria-hidden="true"></pre>' +
      '<textarea data-field="condition" id="conditionTa" rows="10" spellcheck="false">' + esc(v.condition) + '</textarea></div>' +
      '<p class="hint">加粗下划线词条可悬停或点击查看注解，收藏词条使用金色底纹。</p><div id="termStrip"></div>' +
      '</div>' +

      '<div class="card"><h2>诊断与治法</h2>' +
      '<div class="field quick-wrap"><label>诊断 / 证型（中医疾病、证型、西医诊断统一录入）</label>' +
      '<div class="multi" id="diagMulti"></div>' +
      '<input id="diagInput" placeholder="如：胃痛 / 肝郁脾虚证 / 慢性胃炎 / mxwy" autocomplete="off">' +
      '<div id="diagResults" class="quick-results hidden"></div>' +
      '<p class="hint">输入知识库没有的诊断或证型后按回车，会保存到「待补充知识」，便于以后由 AI 辅助解释并经你审核。</p></div>' +
      '<div class="field quick-wrap"><label>治法</label>' +
      '<input id="treatInput" placeholder="如：平肝潜阳 / pgqy" autocomplete="off">' +
      '<div id="treatInputResults" class="quick-results hidden"></div></div>' +
      '<div id="treatSugg"></div>' +
      '</div>' +

      '<div class="card"><div class="card-title-row"><h2>方药</h2><button class="secondary small" id="herbEditBtn">编辑药块</button></div>' +
      '<div class="field quick-wrap"><label>添加药物/方剂</label>' +
      '<input id="herbInput" placeholder="如：ch / xcht / 柴胡" autocomplete="off">' +
      '<div id="herbResults" class="quick-results hidden"></div></div>' +
      '<div id="herbEditHint" class="hint hidden">编辑模式下可换药、删除；按住或长按药块拖动排序。</div>' +
      '<div id="herbGrid"></div>' +
      '<div id="herbSkipHint" class="hint"></div>' +
      '<div id="pairRow"></div>' +
      '<div class="field mt8"><label>方名 / 加减说明</label>' +
      '<textarea data-field="prescriptionNote" rows="2" placeholder="如：小柴胡汤合二陈汤加减">' + esc(v.prescriptionNote) + '</textarea></div>' +
      '<div id="noteFormulaChips"></div>' +
      '<div id="formulaSourceRow"></div>' +
      '</div>' +

      '<div class="card"><div id="tempRow"></div></div>' +

      '<div class="card"><h2>备注</h2>' +
      '<div class="field"><textarea data-field="notes" rows="4" placeholder="针灸及其他疗法、医嘱、跟诊体会、老师讲解要点等">' + esc(v.notes) + '</textarea></div>' +
      '<div class="data-row"><button class="secondary small" id="addNoteImageBtn">＋ 上传图片</button>' +
      '<input type="file" id="noteImageInput" accept="image/*" multiple class="hidden"></div>' +
      '<p class="hint">图片会压缩后保存在本机，并随 JSON 备份导出；点击图片看大图，点 × 删除。</p>' +
      '<div id="noteImageGrid" class="note-image-grid"></div>' +
      '</div>' +

      '<button class="danger" id="delVisitBtn" style="width:100%">删除本次就诊记录</button>' +
      '<div style="height:40px"></div>' +
      '</div>' + historyHTML;

    setStatus('已保存');

    function closeHistory() {
      var overlay = document.getElementById('historyOverlay');
      if (overlay) overlay.classList.add('hidden');
    }
    var openHistoryBtn = document.getElementById('openHistoryBtn');
    if (openHistoryBtn) openHistoryBtn.onclick = function () { document.getElementById('historyOverlay').classList.remove('hidden'); };
    var closeHistoryBtn = document.getElementById('closeHistoryBtn');
    if (closeHistoryBtn) closeHistoryBtn.onclick = closeHistory;
    var historyOverlay = document.getElementById('historyOverlay');
    if (historyOverlay) historyOverlay.addEventListener('click', function (e) { if (e.target === historyOverlay) closeHistory(); });
    Array.prototype.forEach.call(app.querySelectorAll('[data-history-open]'), function (el) {
      el.onclick = function () { location.hash = '#/visit/' + p.id + '/' + el.dataset.historyOpen; };
    });
    Array.prototype.forEach.call(app.querySelectorAll('[data-history-import]'), function (el) {
      el.onclick = function () {
        var old = findVisit(p, el.dataset.historyImport);
        if (!old) return;
        function applyHistory() {
          ['condition', 'menstrualHistory', 'tcmDiagnosis', 'syndrome', 'westernDiagnosis', 'treatment', 'prescriptionNote', 'notes'].forEach(function (field) {
            v[field] = old[field] || '';
          });
          v.herbs = JSON.parse(JSON.stringify(old.herbs || []));
          v.noteImages = JSON.parse(JSON.stringify(old.noteImages || []));
          v.updatedAt = Date.now();
          persist();
          renderVisitEditor(pid, vid);
          toast('已引入 ' + (old.visitDate || '') + ' 的就诊内容，就诊日期保持本次不变');
        }
        var hasContent = v.herbs.length || diagnosisList(v).length || v.treatment || v.notes ||
          (v.condition && v.condition !== COND_LABELS.join('\n'));
        if (hasContent) uiConfirm('引入会替换当前病情、诊断、方药和备注，但保留本次就诊日期。确定继续？', applyHistory, '确认引入');
        else applyHistory();
      };
    });

    // 自动保存
    var saveTimer = null;
    function markDirty(cb) {
      v.updatedAt = Date.now();
      setStatus('保存中…');
      clearTimeout(saveTimer);
      saveTimer = setTimeout(function () {
        function save() {
          persist();
          if (cb) cb();
          setStatus('已保存 ' + now());
        }
        if (window.requestIdleCallback) window.requestIdleCallback(save, { timeout: 1000 });
        else setTimeout(save, 0);
      }, 500);
    }
    Array.prototype.forEach.call(app.querySelectorAll('[data-field]'), function (el) {
      el.addEventListener('input', function () {
        v[el.dataset.field] = el.value;
        if (el.dataset.field === 'visitDate') {
          document.getElementById('visitAgeLabel').textContent = '就诊时 ' + visitAgeText(p, v);
        }
        markDirty(function () {
          if (el.dataset.field === 'visitDate') {
            headerTitle.textContent = p.name + ' · ' + (v.visitDate || '就诊记录');
          }
        });
        if (el.dataset.field !== 'condition' && (el.dataset.field === 'tcmDiagnosis' || el.dataset.field === 'syndrome' || el.dataset.field === 'westernDiagnosis' || el.dataset.field === 'prescriptionNote')) {
          onContentChange(el.dataset.field);
        }
      });
    });

    document.getElementById('delVisitBtn').onclick = function () {
      uiConfirm('确定删除这次就诊记录吗？删除后无法恢复！', function () {
        p.visits = p.visits.filter(function (x) { return x.id !== vid; });
        persist();
        location.hash = '#/patient/' + p.id;
      });
    };

    // ===== 词条识别 + 悬浮弹窗 =====
    var termStrip = document.getElementById('termStrip');
    var conditionHighlight = document.getElementById('conditionHighlight');
    var lastAutoTerm = '';
    var autoPopTimer = null;

    function regexEscape(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
    function refreshConditionHighlight(terms) {
      var text = v.condition || '';
      var hits = terms.filter(function (t, i) {
        return text.indexOf(t) >= 0 && terms.indexOf(t) === i;
      }).sort(function (a, b) { return b.length - a.length; });
      if (!hits.length) {
        conditionHighlight.textContent = text + '\n';
        return;
      }
      var re = new RegExp(hits.map(regexEscape).join('|'), 'g');
      var h = '', last = 0, m;
      while ((m = re.exec(text))) {
        h += esc(text.slice(last, m.index)) + '<span class="inline-term' + (isFavoriteTerm(m[0]) ? ' favorite-term' : '') + '" data-term="' + esc(m[0]) + '">' + esc(m[0]) + '</span>';
        last = m.index + m[0].length;
      }
      conditionHighlight.innerHTML = h + esc(text.slice(last)) + '\n';
      Array.prototype.forEach.call(conditionHighlight.querySelectorAll('.inline-term'), function (el) {
        el.addEventListener('mouseenter', function () { showPop(el, el.dataset.term); });
        el.addEventListener('mouseleave', scheduleHidePop);
        el.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          showPop(el, el.dataset.term);
        });
      });
    }

    function refreshTerms(autoPopAnchor) {
      var text = v.condition + ' ' + v.tcmDiagnosis + ' ' + v.syndrome + ' ' + v.westernDiagnosis;
      var terms = detectTerms(text);
      refreshConditionHighlight(terms);
      if (!terms.length) { termStrip.innerHTML = ''; return; }
      termStrip.innerHTML = '<div class="sugg-label">识别到（悬停/点击查看）：</div><div class="term-strip">' +
        terms.map(function (t) { return '<span class="term-chip' + (isFavoriteTerm(t) ? ' favorite-term' : '') + '" data-term="' + esc(t) + '">' + esc(t) + '</span>'; }).join('') +
        '</div>';
      Array.prototype.forEach.call(termStrip.querySelectorAll('.term-chip'), function (el) {
        el.addEventListener('mouseenter', function () { showPop(el, el.dataset.term); });
        el.addEventListener('mouseleave', scheduleHidePop);
        el.addEventListener('click', function (e) {
          e.stopPropagation();
          showPop(el, el.dataset.term);
        });
      });
      // 刚输入完整词条时自动弹出一次
      if (autoPopAnchor) {
        var tail = v.condition.trim();
        var hit = null;
        for (var i = 0; i < terms.length; i++) {
          if (tail.slice(-terms[i].length) === terms[i]) { hit = terms[i]; break; }
        }
        if (hit && hit !== lastAutoTerm) {
          lastAutoTerm = hit;
          clearTimeout(autoPopTimer);
          showPop(autoPopAnchor, hit);
          autoPopTimer = setTimeout(hidePop, 5000);
        }
      }
    }

    // ===== 治法推荐 =====
    var treatSugg = document.getElementById('treatSugg');
    function refreshTreatment() {
      var sug = [];
      var idx = buildTermIndex();
      // 已填的证型（合并在中医诊断字段里）带出对应治法
      (v.tcmDiagnosis || '').split('、').forEach(function (name) {
        name = name.trim();
        if (name && idx[name] && idx[name].type === 'syndrome' && idx[name].data.treatment) {
          if (sug.indexOf(idx[name].data.treatment) < 0) sug.push(idx[name].data.treatment);
        }
      });
      (v.syndrome || '').split('、').forEach(function (syn) {
        syn = syn.trim();
        if (syn && idx[syn] && idx[syn].type === 'syndrome' && idx[syn].data.treatment) {
          if (sug.indexOf(idx[syn].data.treatment) < 0) sug.push(idx[syn].data.treatment);
        }
      });
      var diseases = [];
      (v.tcmDiagnosis || '').split('、').forEach(function (name) {
        var e = idx[name.trim()];
        if (e && (e.type === 'disease' || e.type === 'alias') && diseases.indexOf(e.data) < 0) diseases.push(e.data);
      });
      detectTerms(v.condition).forEach(function (t) {
        var e = idx[t];
        if (e && (e.type === 'disease' || e.type === 'alias') && diseases.indexOf(e.data) < 0) diseases.push(e.data);
      });
      diseases.forEach(function (d) {
        (d.syndromes || []).forEach(function (s) {
          if (s.treatment && sug.indexOf(s.treatment) < 0) sug.push(s.treatment);
        });
      });
      sug = sug.slice(0, 6);
      if (!sug.length) { treatSugg.innerHTML = ''; return; }
      treatSugg.innerHTML = '<div class="sugg-label">推荐治法：</div><div class="term-strip">' +
        sug.map(function (s) { return '<span class="rec-chip" data-t="' + esc(s) + '">' + esc(s) + '</span>'; }).join('') + '</div>';
      Array.prototype.forEach.call(treatSugg.querySelectorAll('.rec-chip'), function (el) {
        el.addEventListener('mouseenter', function () { showTreatPop(el, el.dataset.t); });
        el.addEventListener('mouseleave', scheduleHidePop);
        el.onclick = function (e) {
          e.stopPropagation();
          v.treatment = el.dataset.t;
          document.getElementById('treatInput').value = v.treatment;
          markDirty();
          showTreatPop(el, el.dataset.t);
        };
      });
    }

    var contentScanTimer = null;
    function onContentChange(field) {
      clearTimeout(contentScanTimer);
      if (field === 'prescriptionNote') {
        contentScanTimer = setTimeout(refreshNoteFormulas, 100);
        return;
      }
      function scan() {
        refreshTerms(field === 'condition' ? app.querySelector('[data-field="condition"]') : null);
        refreshTreatment();
      }
      if (field === 'condition') contentScanTimer = setTimeout(scan, 120);
      else scan();
    }

    // ===== 统一诊断与通用联想 =====
    function suggestionScore(name, py, q) {
      name = (name || '').toLowerCase();
      py = (py || '').toLowerCase();
      if (name === q) return 0;
      if (py && py === q) return 1;
      if (name.indexOf(q) === 0) return 2;
      if (py && py.indexOf(q) === 0) return 3;
      if (name.indexOf(q) >= 0) return 4;
      return 5;
    }
    function bindSuggest(input, results, searchFn, itemHTML, onPick) {
      input.addEventListener('input', function () {
        var q = input.value.trim().toLowerCase();
        if (!q) { results.classList.add('hidden'); return; }
        var found = searchFn(q);
        var items = found.slice(0, 20);
        if (!items.length) { results.classList.add('hidden'); return; }
        results.innerHTML = items.map(itemHTML).join('') +
          (found.length > items.length ? '<div class="q-more">共 ' + found.length + ' 条，继续输入可缩小范围</div>' : '');
        results.classList.remove('hidden');
        Array.prototype.forEach.call(results.querySelectorAll('.q-item'), function (el) {
          el.onmousedown = function (e) {
            e.preventDefault();
            onPick(items[Number(el.dataset.i)]);
            input.value = '';
            results.classList.add('hidden');
            input.focus();
          };
        });
      });
      input.addEventListener('blur', function () {
        setTimeout(function () { results.classList.add('hidden'); }, 150);
      });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && input.value.trim()) {
          e.preventDefault();
          onPick(null);
          input.value = '';
          results.classList.add('hidden');
        }
      });
    }

    // 旧数据迁移：独立"辨证"字段并入统一诊断
    if (v.syndrome) {
      var synParts = v.syndrome.split('、').map(function (s) { return s.trim(); }).filter(Boolean);
      var tcmParts = (v.tcmDiagnosis || '').split('、').map(function (s) { return s.trim(); }).filter(Boolean);
      synParts.forEach(function (s) { if (tcmParts.indexOf(s) < 0) tcmParts.push(s); });
      v.tcmDiagnosis = tcmParts.join('、');
      v.syndrome = '';
      persist();
    }
    v.diagnosisKinds = v.diagnosisKinds || {};
    v.diagnosisOrder = Array.isArray(v.diagnosisOrder) ? v.diagnosisOrder : [];

    function allDiseases() { return allDiseaseEntries(); }
    var ALL_SYNDROMES = [];
    var seenSyndromes = {};
    allDiseases().forEach(function (d) {
      (d.syndromes || []).forEach(function (s) {
        if (seenSyndromes[s.name]) return;
        seenSyndromes[s.name] = true;
        ALL_SYNDROMES.push({ name: s.name, py: s.py || toPy(s.name) || '', treatment: s.treatment || '', disease: d.name, pending: s.pending });
      });
    });
    allIndependentSyndromes().forEach(function (s) {
      if (seenSyndromes[s.name]) return;
      seenSyndromes[s.name] = true;
      ALL_SYNDROMES.push({ name: s.name, py: s.py || toPy(s.name) || '', treatment: s.treatment || '', disease: s.cat || '中医诊断学', pending: s.pending });
    });
    function inferDiagnosisKind(name) {
      if (v.diagnosisKinds[name]) return v.diagnosisKinds[name];
      if (allWesternEntries().some(function (w) { return w.name === name; })) return 'W';
      if (ALL_SYNDROMES.some(function (s) { return s.name === name; })) return 'S';
      return 'D';
    }
    function getDiagnoses() {
      var existing = diagnosisList(v);
      var arr = v.diagnosisOrder.filter(function (name) { return existing.indexOf(name) >= 0; });
      existing.forEach(function (name) { if (arr.indexOf(name) < 0) arr.push(name); });
      return arr;
    }
    function setDiagnoses(arr) {
      var tcm = [], western = [];
      v.diagnosisOrder = arr.slice();
      arr.forEach(function (name) {
        if (inferDiagnosisKind(name) === 'W') western.push(name);
        else tcm.push(name);
      });
      v.tcmDiagnosis = tcm.join('、');
      v.westernDiagnosis = western.join('、');
      v.syndrome = '';
      markDirty();
      onContentChange('tcmDiagnosis');
    }
    function diagnosisPending(name) {
      var d = allDiseases().filter(function (x) { return x.name === name; })[0];
      var s = ALL_SYNDROMES.filter(function (x) { return x.name === name; })[0];
      var w = allWesternEntries().filter(function (x) { return x.name === name; })[0];
      return !!((d && d.pending) || (s && s.pending) || (w && w.pending));
    }
    function renderDiagnoses() {
      var box = document.getElementById('diagMulti');
      var arr = getDiagnoses();
      box.innerHTML = arr.map(function (name, i) {
        var kind = inferDiagnosisKind(name);
        var label = diagnosisPending(name) ? '待' : ({ W: '西', S: '证', D: '病' }[kind] || '病');
        return '<span class="multi-chip' + (isFavoriteTerm(name) ? ' favorite-term' : '') + '" data-i="' + i + '" title="悬停/点击查看或编辑说明"><span class="diag-kind">' + label + '</span>' + esc(name) +
          '<span class="mc-del" data-i="' + i + '">×</span></span>';
      }).join('');
      Array.prototype.forEach.call(box.querySelectorAll('.multi-chip'), function (el) {
        el.addEventListener('mouseenter', function () { showPop(el, arr[Number(el.dataset.i)]); });
        el.addEventListener('mouseleave', scheduleHidePop);
        el.addEventListener('click', function (e) {
          e.stopPropagation();
          showPop(el, arr[Number(el.dataset.i)]);
        });
      });
      Array.prototype.forEach.call(box.querySelectorAll('.mc-del'), function (el) {
        el.onclick = function (e) {
          e.stopPropagation();
          arr.splice(Number(el.dataset.i), 1);
          setDiagnoses(arr);
          renderDiagnoses();
        };
      });
    }
    function ensurePendingKnowledge(name, kind) {
      var exists = allDiseases().some(function (x) { return x.name === name; }) ||
        ALL_SYNDROMES.some(function (x) { return x.name === name; }) ||
        allWesternEntries().some(function (x) { return x.name === name; });
      if (exists) return;
      if (kind === 'S') {
        customKB.syndromes.push({ name: name, py: toPy(name) || '', cat: '临床待补充', symptoms: '', tongue: '', pulse: '', treatment: '', formulas: '', note: '由病例录入，待补充证候表现、病因病机及辨证要点。', source: '病例录入，待人工或 AI 审核补充', pending: true });
        ALL_SYNDROMES.push({ name: name, py: toPy(name) || '', treatment: '', disease: '临床待补充', pending: true });
      } else {
        customKB.diseases.push({ name: name, py: toPy(name) || '', cat: '临床待补充', alias: '', syndromes: [], note: '由病例录入，待补充诊断要点、病因病机及鉴别内容。', source: '病例录入，待人工或 AI 审核补充', pending: true });
      }
      customKB[kind === 'S' ? 'syndromes' : 'diseases'] = mergeKB([customKB[kind === 'S' ? 'syndromes' : 'diseases']], kind === 'S' ? 'syndromes' : 'diseases');
      persistKB();
      TERM_INDEX = null;
      TREAT_INDEX = null;
      toast('已保存，并加入知识库「待补充」');
    }
    function addDiagnosis(name, kind) {
      name = (name || '').trim().replace(/[、\n]/g, '');
      if (!name) return;
      if (!kind) {
        if (allWesternEntries().some(function (w) { return w.name === name; })) kind = 'W';
        else if (ALL_SYNDROMES.some(function (s) { return s.name === name; })) kind = 'S';
        else kind = name.indexOf('证') >= 0 ? 'S' : 'D';
      }
      v.diagnosisKinds[name] = kind;
      ensurePendingKnowledge(name, kind);
      var arr = getDiagnoses();
      if (arr.indexOf(name) < 0) arr.push(name);
      setDiagnoses(arr);
      renderDiagnoses();
    }
    bindSuggest(
      document.getElementById('diagInput'),
      document.getElementById('diagResults'),
      function (q) {
        var items = [];
        allDiseases().forEach(function (d) {
          var py = d.py || toPy(d.name) || '';
          var aliasMatch = d.alias && d.alias.toLowerCase().indexOf(q) >= 0;
          var score = suggestionScore(d.name, py, q);
          if (score < 5 || aliasMatch) items.push({ kind: 'D', data: d, score: aliasMatch && score >= 5 ? 5 : score });
        });
        ALL_SYNDROMES.forEach(function (s) {
          var score = suggestionScore(s.name, s.py, q);
          if (score < 5) items.push({ kind: 'S', data: s, score: score });
        });
        allWesternEntries().forEach(function (w) {
          var score = suggestionScore(w.name, w.py || toPy(w.name) || '', q);
          if (score < 5) items.push({ kind: 'W', data: w, score: score });
        });
        return items.sort(function (a, b) { return a.score - b.score || a.data.name.length - b.data.name.length; });
      },
      function (it, i) {
        if (it.kind === 'W') {
          return '<div class="q-item" data-i="' + i + '"><div class="t"><span class="tag">西</span>' + esc(it.data.name) + '</div><div class="sub">' + esc(it.data.brief || '') + '</div></div>';
        }
        if (it.kind === 'S') {
          return '<div class="q-item" data-i="' + i + '"><div class="t"><span class="tag">' + (it.data.pending ? '待' : '证') + '</span>' + esc(it.data.name) + '</div>' +
            '<div class="sub">' + esc(it.data.disease + (it.data.treatment ? ' · 治法：' + it.data.treatment : '')) + '</div></div>';
        }
        var d = it.data;
        var sub = (d.syndromes || []).map(function (s) { return s.name; }).join('、') || d.alias || d.note || '';
        return '<div class="q-item" data-i="' + i + '"><div class="t"><span class="tag">' + (d.pending ? '待' : '病') + '</span>' + esc(d.name) + '</div><div class="sub">' + esc(sub) + '</div></div>';
      },
      function (it) {
        if (it) addDiagnosis(it.data.name, it.kind);
        else addDiagnosis(document.getElementById('diagInput').value, null);
      }
    );

    // 治法：从全部证型的治法中去重建索引
    var ALL_TREATMENTS = [];
    var seenT = {};
    allDiseases().forEach(function (d) {
      (d.syndromes || []).forEach(function (s) {
        if (s.treatment && !seenT[s.treatment]) {
          seenT[s.treatment] = 1;
          ALL_TREATMENTS.push({ name: s.treatment, py: toPy(s.treatment) || '', disease: d.name });
        }
      });
    });
    allIndependentSyndromes().forEach(function (s) {
      if (s.treatment && !seenT[s.treatment]) {
        seenT[s.treatment] = 1;
        ALL_TREATMENTS.push({ name: s.treatment, py: toPy(s.treatment) || '', disease: s.cat || '中医诊断学' });
      }
    });
    bindSuggest(
      document.getElementById('treatInput'),
      document.getElementById('treatInputResults'),
      function (q) {
        return ALL_TREATMENTS.filter(function (t) {
          return (t.py && t.py.indexOf(q) === 0) || t.name.indexOf(q) >= 0;
        }).sort(function (a, b) { return suggestionScore(a.name, a.py, q) - suggestionScore(b.name, b.py, q); });
      },
      function (t, i) {
        return '<div class="q-item" data-i="' + i + '"><div class="t"><span class="tag">治</span>' + esc(t.name) + '</div>' +
          '<div class="sub">常见于：' + esc(t.disease) + '</div></div>';
      },
      function (t) {
        var input = document.getElementById('treatInput');
        v.treatment = t ? t.name : input.value.trim();
        input.value = v.treatment;
        markDirty();
        refreshTreatment();
      }
    );
    // 治法输入框内容匹配已知治法时，悬停可看详解
    var treatInputEl = document.getElementById('treatInput');
    treatInputEl.addEventListener('mouseenter', function () {
      if (v.treatment && buildTreatIndex()[v.treatment]) showTreatPop(treatInputEl, v.treatment);
    });
    treatInputEl.addEventListener('mouseleave', scheduleHidePop);
    treatInputEl.addEventListener('input', function () {
      v.treatment = treatInputEl.value;
      markDirty();
    });

    renderDiagnoses();

    // ===== 病情记录模板保护（回滚式：动到固定行标题就恢复上一步） =====
    var condTa = document.getElementById('conditionTa');
    var lastGood = condTa.value;
    function templateValid(text) {
      var pos = 0;
      for (var i = 0; i < COND_LABELS.length; i++) {
        var idx = text.indexOf((pos === 0 ? '' : '\n') + COND_LABELS[i], pos);
        // 首个标签必须出现在开头，其余必须各占新行且顺序不变
        if (i === 0 && text.indexOf(COND_LABELS[0]) !== 0) return false;
        if (idx < 0) return false;
        pos = idx + COND_LABELS[i].length;
      }
      return true;
    }
    function growTa() {
      condTa.style.height = 'auto';
      condTa.style.height = Math.max(condTa.scrollHeight, 200) + 'px';
      conditionHighlight.style.height = condTa.style.height;
    }
    condTa.addEventListener('scroll', function () {
      conditionHighlight.scrollTop = condTa.scrollTop;
      conditionHighlight.scrollLeft = condTa.scrollLeft;
    });
    condTa.addEventListener('input', function () {
      if (templateValid(condTa.value)) {
        lastGood = condTa.value;
      } else {
        condTa.value = lastGood;
        condTa.selectionStart = condTa.selectionEnd = lastGood.length;
      }
      growTa();
      v.condition = condTa.value;
      var menstrualLine = v.condition.match(/(?:^|\n)月经史：([^\n]*)/);
      v.menstrualHistory = menstrualLine ? menstrualLine[1].trim() : '';
      markDirty();
      onContentChange('condition');
    });
    growTa();

    // ===== 方药：药块网格 =====
    var herbGrid = document.getElementById('herbGrid');
    var pairRow = document.getElementById('pairRow');
    var tempRow = document.getElementById('tempRow');
    var formulaHerbCache = {};

    // 按"去前缀后的药名"去重（如 炙甘草 与 甘草 视为同一味）
    function herbBaseName(name) {
      var h = findHerb(name);
      return h ? h.name : name;
    }
    // 剂量统一为克数（纯数字）：4枚→12、3片→9、30ml→30、适量/空→库中默认量
    function doseToGrams(doseStr, herbName) {
      var d = (doseStr || '').trim();
      var m = d.match(/^([\d.]+)(.*)$/);
      if (!m) {
        var h = findHerb(herbName);
        var dm = (((h || {}).dosage) || '').match(/^([\d.]+)/);
        return dm ? dm[1] : '';
      }
      var n = parseFloat(m[1]);
      var unit = m[2] || '';
      if (unit === '' || unit === 'g' || unit === '克' || unit === 'ml' || unit === 'mL') {
        return String(Math.round(n * 10) / 10);
      }
      if (unit.indexOf('枚') >= 0 || unit.indexOf('片') >= 0) return String(Math.round(n * 3 * 10) / 10);
      return String(Math.round(n * 10) / 10);
    }
    function addHerbs(list) {
      var skipped = [];
      list.forEach(function (hb) {
        var base = herbBaseName(hb.name);
        var dup = v.herbs.some(function (x) { return herbBaseName(x.name) === base; });
        if (dup) { skipped.push(hb.name); return; }
        hb.dose = doseToGrams(hb.dose, hb.name);
        v.herbs.push(hb);
      });
      return skipped;
    }
    // 药性寒热分区（把每味药放进对应区域）
    var TEMP_ZONES = ['大寒', '寒', '微寒', '凉', '平', '微温', '温', '热', '大热'];
    function natureZone(name) {
      var h = findHerb(name);
      if (!h || !h.nature) return null;
      var seg = h.nature.split('。')[0];
      var map = ['大热', '大寒', '微温', '微寒', '热', '寒', '温', '凉', '平'];
      for (var i = 0; i < map.length; i++) {
        if (seg.indexOf(map[i]) >= 0) return map[i];
      }
      return '平';
    }
    // 对药识别
    function findPairs() {
      var bases = v.herbs.map(function (hb) {
        var h = findHerb(hb.name);
        return h && h.parent ? h.parent : herbBaseName(hb.name);
      });
      return allPairEntries().filter(function (pr) {
        return bases.indexOf(pr.a) >= 0 && bases.indexOf(pr.b) >= 0;
      });
    }

    function renderPairsAndTemp() {
      var pairs = findPairs();
      if (pairRow) {
        pairRow.innerHTML = pairs.length
          ? '<div class="sugg-label">对药（悬停/点击看方解）：</div><div class="term-strip">' +
            pairs.map(function (pr, i) {
              return '<span class="pair-chip' + (isFavorite('pairs', pairName(pr)) ? ' favorite-term' : '') + '" data-i="' + i + '">' + esc(pr.a) + '·' + esc(pr.b) + '</span>';
            }).join('') + '</div>'
          : '';
        Array.prototype.forEach.call(pairRow.querySelectorAll('.pair-chip'), function (el) {
          function showPairEditorPop() {
            var pr = pairs[Number(el.dataset.i)];
            showPopRaw(el, popContent('pair', pr));
            addPopFavorite('pairs', pairName(pr), el);
            addPopEdit(function () { openQuickKnowledgeEditor('pair', pr, null, false); });
          }
          el.addEventListener('mouseenter', showPairEditorPop);
          el.addEventListener('mouseleave', scheduleHidePop);
          el.addEventListener('click', function (e) {
            e.stopPropagation();
            showPairEditorPop();
          });
        });
      }
      if (tempRow) {
        if (!v.herbs.length) { tempRow.innerHTML = ''; tempRow.parentElement.style.display = 'none'; return; }
        tempRow.parentElement.style.display = '';
        // 分区归药（只显示有药的区，自动换行，无需横滑）
        var zones = {};
        TEMP_ZONES.forEach(function (z) { zones[z] = []; });
        var unknown = [];
        v.herbs.forEach(function (hb) {
          var z = natureZone(hb.name);
          if (z === null) unknown.push(hb.name);
          else zones[z].push(hb.name + (hb.dose ? hb.dose + 'g' : ''));
        });
        var h = '<div class="temp-wrap"><div class="temp-title">药性分布（寒 → 热）：</div><div class="temp-zones">';
        TEMP_ZONES.forEach(function (z, i) {
          if (!zones[z].length) return;
          h += '<div class="tz tz-' + i + '">' +
            '<div class="tz-label">' + z + '</div>' +
            '<div class="tz-herbs">' + zones[z].map(function (n) { return '<span>' + esc(n) + '</span>'; }).join('') + '</div></div>';
        });
        h += '</div>' + (unknown.length ? '<div class="hint mt8">药性未收录：' + esc(unknown.join('、')) + '</div>' : '') + '</div>';
        tempRow.innerHTML = h;
      }
    }

    var dragChip = null;
    var dragClone = null;
    function herbGridEl() { return herbGrid.querySelector('.herb-grid'); }
    function herbChips() {
      var grid = herbGridEl();
      return grid ? Array.prototype.slice.call(grid.querySelectorAll('.herb-chip')) : [];
    }
    function animateHerbPositions(before) {
      if (dragClone) return;
      herbChips().forEach(function (el) {
        if (el === dragChip || !el.animate) return;
        var old = before.get(el);
        if (!old) return;
        var nowRect = el.getBoundingClientRect();
        var dx = old.left - nowRect.left, dy = old.top - nowRect.top;
        if (dx || dy) el.animate([
          { transform: 'translate(' + dx + 'px,' + dy + 'px)' },
          { transform: 'translate(0,0)' }
        ], { duration: 170, easing: 'ease-out' });
      });
    }
    function moveDraggedChip(target, after) {
      var grid = herbGridEl();
      if (!grid || !dragChip || !target || target === dragChip) return;
      var reference = after ? target.nextSibling : target;
      if (reference === dragChip) return;
      var before = dragClone ? null : new Map(herbChips().map(function (el) { return [el, el.getBoundingClientRect()]; }));
      grid.insertBefore(dragChip, reference);
      if (before) animateHerbPositions(before);
    }
    function finishHerbDrag(orderedOverride) {
      if (dragClone) dragClone.remove();
      dragClone = null;
      if (!dragChip) { dragChip = null; return; }
      var original = v.herbs.slice();
      var ordered = orderedOverride || herbChips().map(function (el) { return original[Number(el.dataset.i)]; }).filter(Boolean);
      dragChip = null;
      if (ordered.length === original.length) v.herbs = ordered;
      markDirty();
      renderHerbs(true);
    }
    function bindHerbDrag(chip) {
      chip.addEventListener('dragstart', function (e) {
        if (!herbEditMode || e.target.closest('input, button')) { e.preventDefault(); return; }
        dragChip = chip;
        chip.classList.add('dragging');
        herbGridEl().classList.add('drag-active');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', chip.dataset.i);
      });
      chip.addEventListener('dragover', function (e) {
        if (!dragChip || dragChip === chip) return;
        e.preventDefault();
        e.stopPropagation();
        var r = chip.getBoundingClientRect();
        moveDraggedChip(chip, e.clientX > r.left + r.width / 2);
      });
      chip.addEventListener('drop', function (e) { e.preventDefault(); e.stopPropagation(); finishHerbDrag(); });
      chip.addEventListener('dragend', finishHerbDrag);
      chip.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse' || !herbEditMode || e.target.closest('input, button')) return;
        var startX = e.clientX, startY = e.clientY, active = false;
        var offsetX, offsetY;
        function positionClone(x, y) {
          if (!dragClone) return;
          dragClone.style.transform = 'translate3d(' + (x - offsetX) + 'px,' + (y - offsetY) + 'px,0) scale(1.03)';
        }
        function activate() {
          active = true;
          dragChip = chip;
          var rect = chip.getBoundingClientRect();
          offsetX = startX - rect.left;
          offsetY = startY - rect.top;
          dragClone = chip.cloneNode(true);
          dragClone.classList.add('herb-drag-clone');
          dragClone.style.width = rect.width + 'px';
          dragClone.style.height = rect.height + 'px';
          document.body.appendChild(dragClone);
          positionClone(startX, startY);
          chip.classList.add('dragging');
          herbGridEl().classList.add('drag-active');
          try { chip.setPointerCapture(e.pointerId); } catch (_) {}
        }
        var timer = setTimeout(activate, 180);
        var frame = 0, lastX = 0, lastY = 0, lastTarget = null, lastAfter = null;
        function processMove() {
          frame = 0;
          if (!active || !dragChip || !herbGridEl()) return;
          var under = document.elementFromPoint(lastX, lastY);
          var target = under && under.closest ? under.closest('.herb-chip') : null;
          if (target === dragChip || !target || !herbGridEl().contains(target)) target = null;
          if (target !== lastTarget) {
            if (lastTarget) lastTarget.classList.remove('drop-target');
            lastTarget = target;
            if (lastTarget) lastTarget.classList.add('drop-target');
          }
          if (target) {
            var r = target.getBoundingClientRect();
            lastAfter = lastX > r.left + r.width / 2;
          }
          if (lastY < 90) window.scrollBy(0, -8);
          else if (lastY > window.innerHeight - 90) window.scrollBy(0, 8);
        }
        function onMove(ev) {
          if (!active) {
            if (Math.abs(ev.clientX - startX) > 9 || Math.abs(ev.clientY - startY) > 9) clearTimeout(timer);
            return;
          }
          ev.preventDefault();
          lastX = ev.clientX;
          lastY = ev.clientY;
          positionClone(lastX, lastY);
          if (!frame) frame = requestAnimationFrame(processMove);
        }
        function cleanup() {
          clearTimeout(timer);
          if (frame) cancelAnimationFrame(frame);
          frame = 0;
          chip.removeEventListener('pointermove', onMove);
          chip.removeEventListener('pointerup', onUp);
          chip.removeEventListener('pointercancel', onUp);
        }
        function onUp(ev) {
          cleanup();
          if (!active) return;
          ev.preventDefault();
          try { chip.releasePointerCapture(e.pointerId); } catch (_) {}
          var ordered = null;
          if (lastTarget && lastTarget.isConnected) {
            var from = Number(chip.dataset.i), targetIndex = Number(lastTarget.dataset.i);
            ordered = v.herbs.slice();
            var moved = ordered.splice(from, 1)[0];
            var to = targetIndex;
            if (from < targetIndex) to--;
            if (lastAfter) to++;
            ordered.splice(to, 0, moved);
            lastTarget.classList.remove('drop-target');
          }
          finishHerbDrag(ordered);
        }
        chip.addEventListener('pointermove', onMove, { passive: false });
        chip.addEventListener('pointerup', onUp);
        chip.addEventListener('pointercancel', onUp);
      });
    }

    function renderHerbs(skipAnalysis) {
      var editBtn = document.getElementById('herbEditBtn');
      editBtn.textContent = herbEditMode ? '完成' : '编辑药块';
      editBtn.classList.toggle('active', herbEditMode);
      document.getElementById('herbEditHint').classList.toggle('hidden', !herbEditMode);
      if (!v.herbs.length) {
        herbGrid.innerHTML = '<p class="hint mt8">尚未添加药物。在上方输入药名或方名即可生成药块。</p>';
        if (!skipAnalysis) {
          renderPairsAndTemp();
          renderFormulaSources();
        }
        return;
      }
      var h = '<div class="herb-grid' + (herbEditMode ? ' editing' : '') + '">';
      v.herbs.forEach(function (hb, i) {
        var entry = findHerb(hb.name);
        var favorite = isFavorite('herbs', hb.name) || !!(entry && entry.parent && isFavorite('herbs', entry.parent));
        h += '<div class="herb-chip' + (herbEditMode ? ' editing' : '') + (favorite ? ' favorite-term' : '') + '" data-i="' + i + '"' + (herbEditMode ? ' draggable="true" title="按住拖动排序"' : '') + '>' +
          (herbEditMode ? '<button class="hc-del" data-i="' + i + '" title="删除此药">×</button>' : '') +
          '<span class="hc-usage' + (hb.usage ? '' : ' empty') + '" data-i="' + i + '" title="点击选择煎服法">' + esc(hb.usage || '用法') + '</span>' +
          (herbEditMode
            ? '<input class="hc-name-edit" data-i="' + i + '" value="' + esc(hb.name) + '" aria-label="修改药名" title="输入新药名，失焦或回车确认">'
            : '<div class="hc-name" data-i="' + i + '" title="悬停/点击查看或编辑药性">' + esc(hb.name) + '</div>') +
          '<div class="hc-dose-static">' + esc(hb.dose || '—') + (hb.dose ? '<span>g</span>' : '') + '</div>' +
          '</div>';
      });
      h += '</div>';
      herbGrid.innerHTML = h;
      var grid = herbGridEl();
      grid.addEventListener('dragover', function (e) {
        if (!dragChip || e.target !== grid) return;
        e.preventDefault();
        var before = new Map(herbChips().map(function (el) { return [el, el.getBoundingClientRect()]; }));
        grid.appendChild(dragChip);
        animateHerbPositions(before);
      });
      grid.addEventListener('drop', function (e) { e.preventDefault(); finishHerbDrag(); });
      herbChips().forEach(bindHerbDrag);

      Array.prototype.forEach.call(herbGrid.querySelectorAll('.hc-del'), function (el) {
        el.onclick = function () {
          v.herbs.splice(Number(el.dataset.i), 1);
          markDirty();
          renderHerbs();
        };
      });
      Array.prototype.forEach.call(herbGrid.querySelectorAll('.hc-name-edit'), function (el) {
        function replaceHerb() {
          var i = Number(el.dataset.i), raw = el.value.trim();
          if (!raw || raw === v.herbs[i].name) { renderHerbs(); return; }
          var entry = allHerbEntries().filter(function (h) { return h.name === raw; })[0] || findHerb(raw);
          var name = entry ? entry.name : raw;
          var duplicate = v.herbs.some(function (h, j) { return j !== i && herbBaseName(h.name) === herbBaseName(name); });
          if (duplicate) { toast('方中已有「' + name + '」，不能重复添加'); renderHerbs(); return; }
          v.herbs[i].name = name;
          if (entry) {
            v.herbs[i].dose = doseToGrams(entry.dosage || '', name);
            v.herbs[i].usage = herbUsage(name);
          }
          markDirty();
          renderHerbs();
          if (!entry) toast('已替换药名；该药暂未收录，可在知识库中补充');
        }
        el.addEventListener('change', replaceHerb);
        el.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } });
      });
      Array.prototype.forEach.call(herbGrid.querySelectorAll('.hc-usage'), function (el) {
        el.onclick = function (e) {
          e.stopPropagation();
          var idx = Number(el.dataset.i);
          showUsageMenu(el, idx);
        };
      });
      Array.prototype.forEach.call(herbGrid.querySelectorAll('.hc-name'), function (el) {
        el.addEventListener('mouseenter', function () {
          showHerbPop(el, v.herbs[Number(el.dataset.i)].name);
        });
        el.addEventListener('mouseleave', scheduleHidePop);
        el.addEventListener('click', function (e) {
          e.stopPropagation();
          showHerbPop(el, v.herbs[Number(el.dataset.i)].name);
        });
      });
      if (!skipAnalysis) {
        renderPairsAndTemp();
        renderFormulaSources();
      }
    }
    document.getElementById('herbEditBtn').onclick = function () {
      if (dragClone) dragClone.remove();
      dragClone = null;
      dragChip = null;
      herbEditMode = !herbEditMode;
      hidePop();
      renderHerbs(true);
    };
    // 煎服法选择菜单
    var USAGE_MENU = ['先煎', '后下', '包煎', '烊化', '冲服', '另煎', '捣碎', '泡服', '无'];
    function showUsageMenu(anchorEl, idx) {
      var hb = v.herbs[idx];
      var h = '<div class="kp-title">' + esc(hb.name) + '<span class="kp-meta">　选择煎服法</span></div>' +
        '<div class="usage-menu">' + USAGE_MENU.map(function (u) {
          var label = u === '无' ? '（无）' : u;
          var on = (hb.usage || '无') === u || (u === '无' && !hb.usage);
          return '<span class="usage-opt' + (on ? ' on' : '') + '" data-u="' + u + '">' + label + '</span>';
        }).join('') + '</div>';
      showPopRaw(anchorEl, h);
      Array.prototype.forEach.call(popEl.querySelectorAll('.usage-opt'), function (opt) {
        opt.onclick = function (e) {
          e.stopPropagation();
          v.herbs[idx].usage = opt.dataset.u === '无' ? '' : opt.dataset.u;
          markDirty();
          hidePop();
          renderHerbs();
        };
      });
    }
    renderHerbs();

    // 合方命名：小柴胡汤 → 再加二陈汤 → 小柴胡汤合二陈汤加减
    function appendFormulaName(name) {
      var note = (v.prescriptionNote || '').trim();
      if (!note) return name + '加减';
      if (note.indexOf(name) >= 0) return note;
      if (/加减$/.test(note)) return note.slice(0, -2) + '合' + name + '加减';
      return note + '合' + name;
    }
    // 方名/加减说明中识别到的方剂，高亮可悬停看方解
    var noteChips = document.getElementById('noteFormulaChips');
    function refreshNoteFormulas() {
      if (!noteChips) return;
      var hits = [];
      FORMULAS.concat(customKB.formulas).forEach(function (f) {
        if (f.name && v.prescriptionNote && v.prescriptionNote.indexOf(f.name) >= 0 && hits.indexOf(f.name) < 0) {
          hits.push(f.name);
        }
      });
      noteChips.innerHTML = hits.length
        ? '<div class="term-strip"><span class="hint">方剂（悬停/点击看方解）：</span>' +
          hits.map(function (t) { return '<span class="term-chip" data-term="' + esc(t) + '">' + esc(t) + '</span>'; }).join('') + '</div>'
        : '';
      Array.prototype.forEach.call(noteChips.querySelectorAll('.term-chip'), function (el) {
        el.addEventListener('mouseenter', function () { showPop(el, el.dataset.term); });
        el.addEventListener('mouseleave', scheduleHidePop);
        el.addEventListener('click', function (e) {
          e.stopPropagation();
          showPop(el, el.dataset.term);
        });
      });
    }
    refreshNoteFormulas();

    function sourceHerbName(name) {
      var h = findHerb(name);
      return h && h.parent ? h.parent : (h ? h.name : name);
    }
    function formulaSourceHerbs(f) {
      if (formulaHerbCache[f.name]) return formulaHerbCache[f.name];
      var out = [];
      parseComposition((f.composition || '').replace(/[、，,；;]/g, ' ')).forEach(function (h) {
        var name = sourceHerbName(h.name);
        if (name && out.indexOf(name) < 0) out.push(name);
      });
      formulaHerbCache[f.name] = out;
      return out;
    }
    function formulaHerbWeight(name) {
      if (name === '人参') return 0.15;
      if (['生姜', '干姜', '炮姜', '大枣', '红枣'].indexOf(name) >= 0) return 0.2;
      if (name === '甘草') return 0.25;
      return 1;
    }
    function weightedHerbCount(herbs) {
      return herbs.reduce(function (sum, name) { return sum + formulaHerbWeight(name); }, 0);
    }
    function inferFormulaSources() {
      var current = [];
      v.herbs.forEach(function (h) {
        var name = sourceHerbName(h.name);
        if (name && current.indexOf(name) < 0) current.push(name);
      });
      if (current.length < 2) return [];
      var currentWeight = weightedHerbCount(current);
      return allFormulaEntries().map(function (f) {
        var herbs = formulaSourceHerbs(f);
        var matched = herbs.filter(function (name) { return current.indexOf(name) >= 0; });
        var matchedWeight = weightedHerbCount(matched);
        var totalWeight = weightedHerbCount(herbs);
        var coverage = totalWeight ? matchedWeight / totalWeight : 0;
        return { data: f, herbs: herbs, matched: matched, coverage: coverage,
          score: Math.round((coverage * 0.75 + (currentWeight ? matchedWeight / currentWeight : 0) * 0.25) * 100) };
      }).filter(function (m) {
        return m.herbs.length >= 2 && m.matched.length >= 2 && m.coverage >= 0.4;
      }).sort(function (a, b) {
        return b.score - a.score || b.matched.length - a.matched.length || a.herbs.length - b.herbs.length;
      }).slice(0, 8);
    }
    function renderFormulaSources() {
      var row = document.getElementById('formulaSourceRow');
      if (!row) return;
      var matches = inferFormulaSources();
      if (!matches.length) {
        row.innerHTML = v.herbs.length >= 2 ? '<div class="hint mt8">可能来源方剂：暂未发现药味重合度足够的传统方剂。</div>' : '';
        return;
      }
      row.innerHTML = '<div class="sugg-label">可能由以下传统方剂化裁（弱化人参、姜、枣、甘草权重；最多 8 方，仅供学习核对）：</div>' +
        '<div class="term-strip">' + matches.map(function (m, i) {
          return '<span class="term-chip formula-source-chip" data-source-i="' + i + '">' + esc(m.data.name) +
            '<small>' + m.matched.length + '/' + m.herbs.length + '味</small></span>';
        }).join('') + '</div>';
      Array.prototype.forEach.call(row.querySelectorAll('.formula-source-chip'), function (el) {
        function showSource() {
          var m = matches[Number(el.dataset.sourceI)];
          var missing = m.herbs.filter(function (name) { return m.matched.indexOf(name) < 0; });
          showPopRaw(el, '<div class="kp-term">药味重合度 ' + m.score + '% · 仅为来源推测</div>' +
            '<div class="kp-row"><b>重合药味</b>　' + esc(m.matched.join('、')) + '</div>' +
            (missing.length ? '<div class="kp-row"><b>原方未用</b>　' + esc(missing.join('、')) + '</div>' : '') +
            popContent('formula', m.data));
          addPopFavorite('formulas', m.data.name, el);
          addPopEdit(function () { openQuickKnowledgeEditor('formula', m.data, null, false); });
        }
        el.addEventListener('mouseenter', showSource);
        el.addEventListener('mouseleave', scheduleHidePop);
        el.addEventListener('click', function (e) { e.stopPropagation(); showSource(); });
      });
    }
    renderFormulaSources();

    // 旧数据剂量统一为克数（一次性迁移）
    var doseMigrated = false;
    v.herbs.forEach(function (hb) {
      var g = doseToGrams(hb.dose, hb.name);
      if (g !== (hb.dose || '')) { hb.dose = g; doseMigrated = true; }
    });
    if (doseMigrated) { persist(); renderHerbs(); }

    var skipHintTimer = null;
    function showSkipHint(skipped) {
      var el = document.getElementById('herbSkipHint');
      if (!el) return;
      if (!skipped || !skipped.length) { el.textContent = ''; return; }
      el.textContent = '已自动跳过重复药物：' + skipped.join('、');
      clearTimeout(skipHintTimer);
      skipHintTimer = setTimeout(function () { el.textContent = ''; }, 5000);
    }

    var herbInput = document.getElementById('herbInput');
    var herbResults = document.getElementById('herbResults');
    function allHerbs() { return allHerbEntries(); }
    function allFormulas() { return allFormulaEntries(); }
    herbInput.addEventListener('input', function () {
      var q = herbInput.value.trim().toLowerCase();
      if (!q) { herbResults.classList.add('hidden'); return; }
      var found = [];
      allFormulas().forEach(function (f) {
        var py = f.py || toPy(f.name) || '';
        var score = suggestionScore(f.name, py, q);
        if (score < 5) found.push({ kind: 'F', data: f, score: score });
      });
      allHerbs().forEach(function (hb) {
        var py = hb.py || toPy(hb.name) || '';
        var score = suggestionScore(hb.name, py, q);
        if (score < 5) found.push({ kind: 'H', data: hb, score: score });
      });
      var initials = /^[a-z]+$/.test(q);
      found.sort(function (a, b) {
        if (initials && a.kind !== b.kind) return a.kind === 'H' ? -1 : 1;
        return a.score - b.score || a.data.name.length - b.data.name.length || a.data.name.localeCompare(b.data.name, 'zh-CN');
      });
      var items = found.slice(0, 20);
      if (!items.length) { herbResults.classList.add('hidden'); return; }
      herbResults.innerHTML = items.map(function (it, i) {
        if (it.kind === 'F') {
          return '<div class="q-item" data-i="' + i + '"><div class="t"><span class="tag">方</span>' + esc(it.data.name) + '</div>' +
            '<div class="sub">' + esc(it.data.composition || '') + '</div></div>';
        }
        return '<div class="q-item" data-i="' + i + '"><div class="t"><span class="tag">' + (it.data.parent ? '炮' : '药') + '</span>' + esc(it.data.name) +
          (it.data.dosage ? ' ' + esc(it.data.dosage) : '') + (herbUsage(it.data.name) ? '（' + herbUsage(it.data.name) + '）' : '') + '</div>' +
          '<div class="sub">' + esc((it.data.parent ? it.data.parent + ' · ' + (it.data.processing || '炮制品') + ' · ' : '') + (it.data.effect || '')) + '</div></div>';
      }).join('') + (found.length > items.length ? '<div class="q-more">共 ' + found.length + ' 条，继续输入可缩小范围</div>' : '');
      herbResults.classList.remove('hidden');
      Array.prototype.forEach.call(herbResults.querySelectorAll('.q-item'), function (el) {
        el.onmousedown = function (e) {
          e.preventDefault();
          var it = items[Number(el.dataset.i)];
          var skipped;
          if (it.kind === 'F') {
            skipped = addHerbs(parseComposition(it.data.composition));
            v.prescriptionNote = appendFormulaName(it.data.name);
            app.querySelector('[data-field="prescriptionNote"]').value = v.prescriptionNote;
            refreshNoteFormulas();
          } else {
            skipped = addHerbs([{ name: it.data.name, dose: it.data.dosage || '', usage: herbUsage(it.data.name) }]);
          }
          herbInput.value = '';
          herbResults.classList.add('hidden');
          markDirty();
          renderHerbs();
          showSkipHint(skipped);
        };
      });
    });
    herbInput.addEventListener('blur', function () {
      setTimeout(function () { herbResults.classList.add('hidden'); }, 150);
    });

    function renderNoteImages() {
      var grid = document.getElementById('noteImageGrid');
      grid.innerHTML = v.noteImages.map(function (img, i) {
        return '<span class="note-thumb"><img src="' + esc(img.dataUrl) + '" alt="' + esc(img.name || '备注图片') + '" data-image-i="' + i + '">' +
          '<button class="note-image-del" data-image-i="' + i + '" title="删除图片">×</button></span>';
      }).join('');
      Array.prototype.forEach.call(grid.querySelectorAll('img'), function (el) {
        el.onclick = function () {
          var img = v.noteImages[Number(el.dataset.imageI)];
          var viewer = document.createElement('div');
          viewer.className = 'image-viewer';
          viewer.innerHTML = '<button class="secondary" aria-label="关闭">关闭</button><img src="' + esc(img.dataUrl) + '" alt="' + esc(img.name || '备注图片') + '">';
          document.body.appendChild(viewer);
          viewer.onclick = function () { viewer.remove(); };
        };
      });
      Array.prototype.forEach.call(grid.querySelectorAll('.note-image-del'), function (el) {
        el.onclick = function () {
          uiConfirm('删除这张备注图片？', function () {
            v.noteImages.splice(Number(el.dataset.imageI), 1);
            markDirty();
            renderNoteImages();
          });
        };
      });
    }
    function compressNoteImage(file, done) {
      if (!file.type || file.type.indexOf('image/') !== 0) { toast('请选择图片文件'); done(); return; }
      var url = URL.createObjectURL(file);
      var image = new Image();
      function finish(dataUrl) {
        URL.revokeObjectURL(url);
        if (dataUrl) {
          v.noteImages.push({ id: uid(), name: file.name || '备注图片', dataUrl: dataUrl });
          markDirty();
          renderNoteImages();
        }
        done();
      }
      image.onload = function () {
        try {
          var scale = Math.min(1, 1280 / Math.max(image.naturalWidth, image.naturalHeight));
          var canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
          canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
          var dataUrl = canvas.toDataURL('image/jpeg', 0.78);
          if (dataUrl.length > 700000) dataUrl = canvas.toDataURL('image/jpeg', 0.58);
          finish(dataUrl);
        } catch (e) { toast('图片压缩失败，请换一张图片重试'); finish(''); }
      };
      image.onerror = function () { toast('无法读取此图片格式，请转换为 JPG 或 PNG'); finish(''); };
      image.src = url;
    }
    document.getElementById('addNoteImageBtn').onclick = function () { document.getElementById('noteImageInput').click(); };
    document.getElementById('noteImageInput').onchange = function () {
      var input = this, files = Array.prototype.slice.call(input.files || []), i = 0;
      input.value = '';
      function next() {
        if (i >= files.length) return;
        compressNoteImage(files[i++], next);
      }
      next();
    };
    renderNoteImages();

    // 初次渲染：已有内容时识别词条与治法推荐（不自动弹窗）
    refreshTerms(null);
    refreshTreatment();
  }

  // ---------- 视图：完整病例 ----------
  var archiveState = { dateMode: 'calendar', selectedDate: '', startDate: '', endDate: '', calendarMonth: '', q: '' };
  var archiveNavigation = { active: false, restore: false, scroll: 0 };
  window.addEventListener('scroll', function () {
    if ((location.hash || '').indexOf('#/archive') === 0) {
      archiveNavigation.active = true;
      archiveNavigation.scroll = window.scrollY;
    }
  }, { passive: true });
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  function archiveRecords() {
    var records = [];
    patients.forEach(function (p) {
      (p.visits || []).slice().sort(function (a, b) {
        return String(a.visitDate || '').localeCompare(String(b.visitDate || '')) || (a.updatedAt || 0) - (b.updatedAt || 0);
      }).forEach(function (v, i) { records.push({ patient: p, visit: v, sequence: i + 1 }); });
    });
    return records;
  }
  function archiveFormulaNames(v) {
    var names = [];
    allFormulaEntries().forEach(function (f) {
      if (f.name && (v.prescriptionNote || '').indexOf(f.name) >= 0 && names.indexOf(f.name) < 0) names.push(f.name);
    });
    return names;
  }
  function archiveDateMatches(r) {
    var date = r.visit.visitDate || '';
    if (archiveState.dateMode === 'calendar' && archiveState.selectedDate) return date === archiveState.selectedDate;
    if (archiveState.dateMode === 'range') {
      if (/^\d{4}-\d{2}-\d{2}$/.test(archiveState.startDate) && (!date || date < archiveState.startDate)) return false;
      if (/^\d{4}-\d{2}-\d{2}$/.test(archiveState.endDate) && (!date || date > archiveState.endDate)) return false;
    }
    return true;
  }
  function archiveKeywordMatches(r, q) {
    if (!q) return true;
    var v = r.visit, p = r.patient;
    var values = [p.name, p.gender, p.note, p.address, v.visitDate, v.condition, v.treatment,
      v.prescriptionNote, v.notes, diagnosisList(v).join('、'), chiefComplaint(v),
      (v.herbs || []).map(function (h) { return h.name; }).join('、'), archiveFormulaNames(v).join('、')];
    return values.join('\n').toLowerCase().indexOf(q) >= 0;
  }
  function archiveRegexEscape(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function archiveHighlight(text) {
    var terms = detectTerms(text).filter(function (t, i, arr) {
      return text.indexOf(t) >= 0 && arr.indexOf(t) === i;
    }).sort(function (a, b) { return b.length - a.length; });
    if (!terms.length) return esc(text);
    var re = new RegExp(terms.map(archiveRegexEscape).join('|'), 'g');
    var out = '', last = 0, m;
    while ((m = re.exec(text))) {
      out += esc(text.slice(last, m.index)) + '<span class="archive-term' + (isFavoriteTerm(m[0]) ? ' favorite-term' : '') + '" data-term="' + esc(m[0]) + '">' + esc(m[0]) + '</span>';
      last = m.index + m[0].length;
    }
    return out + esc(text.slice(last));
  }
  function archiveSheet(r) {
    var p = r.patient, v = r.visit;
    var dateParts = String(v.visitDate || '').split('-');
    var dateCN = dateParts.length === 3 ? dateParts[0] + '年' + Number(dateParts[1]) + '月' + Number(dateParts[2]) + '日' : (v.visitDate || '未填日期');
    var herbs = (v.herbs || []).map(function (h) {
      return h.name + (h.dose ? h.dose + 'g' : '') + (h.usage ? '（' + h.usage + '）' : '');
    }).join('、');
    var images = (v.noteImages || []).map(function (img, i) {
      return '<img class="archive-note-image" src="' + esc(img.dataUrl) + '" data-archive-image="' + r.patient.id + '|' + v.id + '|' + i + '" alt="备注图片">';
    }).join('');
    return '<article class="case-sheet">' +
      '<div class="case-topline"><span>' + esc(dateCN) + '</span><span class="case-top-actions">序号 <b>' + r.sequence + '</b>' +
      '<button class="secondary small case-open-btn" data-archive-open="' + p.id + '|' + v.id + '">打开病例</button></span></div>' +
      '<table class="case-table"><tbody>' +
      '<tr><th>患者姓名</th><td>' + esc(p.name) + '</td><th>性别</th><td>' + esc(p.gender || '—') + '</td><th>年龄</th><td>' + esc(visitAgeText(p, v)) + '</td></tr>' +
      '<tr><th>单位/住址</th><td colspan="3">' + esc(p.address || '—') + '</td><th>诊断</th><td>' + esc(diagnosisList(v).join('、') || '—') + '</td></tr>' +
      '</tbody></table>' +
      '<section class="case-record"><h3>病案记录：</h3><div class="case-condition">' + archiveHighlight(v.condition || '—') + '</div>' +
      '<div class="case-clinical-lines">' +
      (v.treatment ? '<p><b>治法：</b>' + esc(v.treatment) + '</p>' : '') +
      (herbs ? '<p><b>方药：</b>' + esc(herbs) + '</p>' : '') +
      (v.prescriptionNote ? '<p><b>方名 / 加减：</b>' + esc(v.prescriptionNote) + '</p>' : '') +
      '</div></section>' +
      '<section class="case-reflection"><h3>临证随笔及心得：</h3><div class="case-notes">' + esc(v.notes || '').replace(/\n/g, '<br>') + '</div>' +
      (images ? '<div class="archive-note-images">' + images + '</div>' : '') +
      '<div class="case-signatures"><span>指导老师__________</span><span>师承人员__________</span></div></section>' +
      '</article>';
  }
  function bindArchiveAnnotations() {
    Array.prototype.forEach.call(app.querySelectorAll('[data-archive-open]'), function (el) {
      el.onclick = function () {
        var parts = el.dataset.archiveOpen.split('|');
        rememberArchivePosition();
        location.hash = '#/visit/' + parts[0] + '/' + parts[1];
      };
    });
    Array.prototype.forEach.call(app.querySelectorAll('.archive-term'), function (el) {
      el.addEventListener('mouseenter', function () { showPop(el, el.dataset.term); });
      el.addEventListener('mouseleave', scheduleHidePop);
      el.addEventListener('click', function (e) { e.stopPropagation(); showPop(el, el.dataset.term); });
    });
    Array.prototype.forEach.call(app.querySelectorAll('[data-archive-image]'), function (el) {
      el.onclick = function () {
        var parts = el.dataset.archiveImage.split('|'), p = findPatient(parts[0]);
        var v = p && findVisit(p, parts[1]), img = v && v.noteImages[Number(parts[2])];
        if (!img) return;
        var viewer = document.createElement('div');
        viewer.className = 'image-viewer';
        viewer.innerHTML = '<button class="secondary" aria-label="关闭">关闭</button><img src="' + esc(img.dataUrl) + '" alt="备注图片">';
        document.body.appendChild(viewer);
        viewer.onclick = function () { viewer.remove(); };
      };
    });
  }
  function updateArchiveDateButton() {
    var btn = document.getElementById('archiveDateBtn');
    if (!btn) return;
    var label = '日期';
    if (archiveState.dateMode === 'calendar' && archiveState.selectedDate) label = archiveState.selectedDate.slice(5);
    if (archiveState.dateMode === 'range' && (archiveState.startDate || archiveState.endDate)) {
      label = (archiveState.startDate ? archiveState.startDate.slice(5) : '…') + '～' + (archiveState.endDate ? archiveState.endDate.slice(5) : '…');
    }
    btn.textContent = label;
    btn.classList.toggle('active', label !== '日期');
    btn.title = label === '日期' ? '选择日期或时间段' : label;
  }
  function renderArchiveResults() {
    var q = archiveState.q.trim().toLowerCase();
    var all = archiveRecords();
    var records = all.filter(function (r) { return archiveDateMatches(r) && archiveKeywordMatches(r, q); });
    records.sort(function (a, b) {
      return String(b.visit.visitDate || '').localeCompare(String(a.visit.visitDate || '')) || (b.visit.updatedAt || 0) - (a.visit.updatedAt || 0);
    });
    document.getElementById('archiveResults').innerHTML = records.length
      ? '<div class="case-continuous">' + records.map(archiveSheet).join('') + '</div>'
      : '<div class="empty">没有同时符合日期和关键字条件的就诊病例。</div>';
    document.getElementById('archiveCount').textContent = records.length + '例';
    updateArchiveDateButton();
    bindArchiveAnnotations();
  }
  function ensureArchiveCalendarMonth() {
    if (/^\d{4}-\d{2}$/.test(archiveState.calendarMonth)) return;
    var dates = archiveRecords().map(function (r) { return r.visit.visitDate; }).filter(function (d) {
      return /^\d{4}-\d{2}-\d{2}$/.test(d || '');
    }).sort().reverse();
    var base = archiveState.selectedDate || dates[0];
    if (!base) {
      var t = new Date();
      base = t.getFullYear() + '-' + pad(t.getMonth() + 1) + '-' + pad(t.getDate());
    }
    archiveState.calendarMonth = base.slice(0, 7);
  }
  function renderArchiveDatePanel() {
    var body = document.getElementById('archiveDateBody');
    if (archiveState.dateMode === 'range') {
      body.innerHTML = '<div class="archive-range-inputs"><label>开始日期<input type="text" inputmode="numeric" placeholder="YYYY-MM-DD" id="archiveStartDate" value="' + esc(archiveState.startDate) + '"></label>' +
        '<span>至</span><label>结束日期<input type="text" inputmode="numeric" placeholder="YYYY-MM-DD" id="archiveEndDate" value="' + esc(archiveState.endDate) + '"></label></div>' +
        '<div class="archive-date-actions"><button class="secondary small" id="clearArchiveDate">全部日期</button><span class="hint">可只填开始或结束日期</span></div>';
      document.getElementById('archiveStartDate').addEventListener('input', function () {
        archiveState.startDate = this.value;
        renderArchiveResults();
      });
      document.getElementById('archiveEndDate').addEventListener('input', function () {
        archiveState.endDate = this.value;
        renderArchiveResults();
      });
    } else {
      ensureArchiveCalendarMonth();
      var parts = archiveState.calendarMonth.split('-').map(Number), year = parts[0], month = parts[1] - 1;
      var counts = {};
      archiveRecords().forEach(function (r) {
        var d = r.visit.visitDate;
        if (/^\d{4}-\d{2}-\d{2}$/.test(d || '')) counts[d] = (counts[d] || 0) + 1;
      });
      var firstOffset = (new Date(year, month, 1).getDay() + 6) % 7;
      var days = new Date(year, month + 1, 0).getDate();
      var cells = '';
      for (var blank = 0; blank < firstOffset; blank++) cells += '<span class="archive-day-empty"></span>';
      for (var day = 1; day <= days; day++) {
        var date = year + '-' + pad(month + 1) + '-' + pad(day), count = counts[date] || 0;
        cells += '<button class="archive-day' + (count ? ' has-records' : '') + (archiveState.selectedDate === date ? ' selected' : '') + '"' +
          (count ? ' data-archive-date="' + date + '" title="查看 ' + count + ' 次就诊"' : ' disabled title="此日没有病例"') +
          '>' + day + (count ? '<small>' + count + '</small>' : '') + '</button>';
      }
      body.innerHTML = '<div class="archive-calendar-head"><button class="secondary small" data-archive-month="-1" aria-label="上个月">‹</button>' +
        '<b>' + year + '年' + (month + 1) + '月</b><button class="secondary small" data-archive-month="1" aria-label="下个月">›</button></div>' +
        '<div class="archive-calendar archive-weekdays">' + ['一', '二', '三', '四', '五', '六', '日'].map(function (d) { return '<span>' + d + '</span>'; }).join('') + '</div>' +
        '<div class="archive-calendar">' + cells + '</div>' +
        '<div class="archive-date-actions"><button class="secondary small" id="clearArchiveDate">全部日期</button><span class="hint">' +
        (archiveState.selectedDate ? '已选 ' + archiveState.selectedDate : '亮点日期可点击，数字表示病例数') + '</span></div>';
      Array.prototype.forEach.call(body.querySelectorAll('[data-archive-month]'), function (el) {
        el.onclick = function () {
          var next = new Date(year, month + Number(el.dataset.archiveMonth), 1);
          archiveState.calendarMonth = next.getFullYear() + '-' + pad(next.getMonth() + 1);
          renderArchiveDatePanel();
        };
      });
      Array.prototype.forEach.call(body.querySelectorAll('[data-archive-date]'), function (el) {
        el.onclick = function () {
          archiveState.selectedDate = archiveState.selectedDate === el.dataset.archiveDate ? '' : el.dataset.archiveDate;
          renderArchiveResults();
          closeArchiveDatePicker();
        };
      });
    }
    document.getElementById('clearArchiveDate').onclick = function () {
      archiveState.selectedDate = '';
      archiveState.startDate = '';
      archiveState.endDate = '';
      renderArchiveDatePanel();
      renderArchiveResults();
    };
  }
  function closeArchiveDatePicker() {
    Array.prototype.forEach.call(document.querySelectorAll('.archive-date-overlay'), function (el) { el.remove(); });
  }
  function openArchiveDatePicker() {
    closeArchiveDatePicker();
    var overlay = document.createElement('div');
    overlay.className = 'archive-date-overlay';
    overlay.innerHTML = '<div class="archive-date-modal"><div class="archive-date-modal-head"><div class="archive-date-tabs">' +
      '<button class="secondary small' + (archiveState.dateMode === 'calendar' ? ' active' : '') + '" data-archive-date-mode="calendar">日历</button>' +
      '<button class="secondary small' + (archiveState.dateMode === 'range' ? ' active' : '') + '" data-archive-date-mode="range">时间段</button></div>' +
      '<button class="secondary small" id="closeArchiveDateBtn">关闭</button></div><div id="archiveDateBody"></div>' +
      '<div class="archive-date-modal-footer"><button id="archiveDateDone">完成</button></div></div>';
    document.body.appendChild(overlay);
    Array.prototype.forEach.call(overlay.querySelectorAll('[data-archive-date-mode]'), function (el) {
      el.onclick = function () {
        archiveState.dateMode = el.dataset.archiveDateMode;
        Array.prototype.forEach.call(overlay.querySelectorAll('[data-archive-date-mode]'), function (btn) {
          btn.classList.toggle('active', btn.dataset.archiveDateMode === archiveState.dateMode);
        });
        renderArchiveDatePanel();
        renderArchiveResults();
      };
    });
    document.getElementById('closeArchiveDateBtn').onclick = closeArchiveDatePicker;
    document.getElementById('archiveDateDone').onclick = closeArchiveDatePicker;
    overlay.addEventListener('click', function (e) { if (e.target === overlay) closeArchiveDatePicker(); });
    renderArchiveDatePanel();
  }
  function renderArchive() {
    setHeader('完整病例', false);
    setStatus('');
    var restore = archiveNavigation.restore, scroll = archiveNavigation.scroll;
    archiveNavigation.active = true;
    archiveNavigation.restore = false;
    app.innerHTML = '<div class="container archive-container">' +
      '<div class="archive-controls"><button class="secondary small" id="archiveDateBtn">日期</button>' +
      '<input type="search" id="archiveSearch" value="' + esc(archiveState.q) + '" placeholder="搜索病例" autocomplete="off">' +
      '<span id="archiveCount"></span><button class="secondary small" id="resetArchiveFilters" title="清除筛选">×</button></div>' +
      '<div id="archiveResults"></div></div>';
    document.getElementById('archiveDateBtn').onclick = openArchiveDatePicker;
    var archiveSearchTimer = null;
    document.getElementById('archiveSearch').addEventListener('input', function () {
      archiveState.q = this.value;
      clearTimeout(archiveSearchTimer);
      archiveSearchTimer = setTimeout(renderArchiveResults, 120);
    });
    document.getElementById('resetArchiveFilters').onclick = function () {
      archiveState.selectedDate = '';
      archiveState.startDate = '';
      archiveState.endDate = '';
      archiveState.q = '';
      document.getElementById('archiveSearch').value = '';
      renderArchiveResults();
    };
    renderArchiveResults();
    if (restore) setTimeout(function () { window.scrollTo(0, scroll); }, 50);
  }

  // ---------- 视图：知识库 ----------
  var kbState = { q: '', tab: '全部' };

  function renderKB() {
    setHeader('知识库', true, '#/');
    setStatus('');

    var tabs = ['全部', '疾病', '证型', '舌脉', '中药', '方剂', '西医诊断', '西药', '检验', '症状', '对药', '收藏', '我的添加'];
    app.innerHTML =
      '<div class="container">' +
      '<div class="toolbar"><input type="search" id="kbSearch" placeholder="如：高血压 / 舌红少苔 / 柴胡 / xcht" value="' + esc(kbState.q) + '"></div>' +
      '<div class="kb-tabs">' + tabs.map(function (t) {
        return '<button data-tab="' + t + '"' + (kbState.tab === t ? ' class="active"' : '') + '>' + t + '</button>';
      }).join('') + '</div>' +
      '<div class="toolbar"><button class="secondary" id="addCustomBtn">＋ 添加我的知识（老师讲的方、自己的总结）</button></div>' +
      '<div id="customFormWrap"></div>' +
      '<div id="kbResults"></div>' +
      '<p class="hint mt16">知识库内容仅供学习参考，临床用药请遵医嘱并核对剂量。</p>' +
      '</div>';

    var searchEl = document.getElementById('kbSearch');
    searchEl.addEventListener('input', function () {
      kbState.q = searchEl.value;
      renderKBResults();
    });
    Array.prototype.forEach.call(app.querySelectorAll('.kb-tabs button'), function (el) {
      el.onclick = function () {
        kbState.tab = el.dataset.tab;
        Array.prototype.forEach.call(app.querySelectorAll('.kb-tabs button'), function (x) {
          x.classList.toggle('active', x.dataset.tab === kbState.tab);
        });
        renderKBResults();
      };
    });
    document.getElementById('addCustomBtn').onclick = renderCustomForm;
    renderKBResults();
  }

  // 卡片操作按钮：放在标题行右上角（不展开也能操作）；自定义删除即移除，内置删除为屏蔽（可用「添加我的知识」重新录入）
  function cardActions(type, name, customIdx) {
    var favorite = isFavorite(type, name);
    return '<span class="kb-head-actions">' +
      '<button class="secondary tiny kb-favorite-btn' + (favorite ? ' active' : '') + '" data-fav-type="' + type + '" data-fav-name="' + esc(name) + '">' + (favorite ? '已收藏' : '收藏') + '</button>' +
      '<button class="secondary tiny" data-edit-type="' + type + '" data-edit-name="' + esc(name) + '"' +
      (customIdx !== undefined && customIdx !== null ? ' data-edit-idx="' + customIdx + '"' : '') + '>编辑</button>' +
      '<button class="danger tiny" data-del-type="' + type + '" data-del-name="' + esc(name) + '"' +
      (customIdx !== undefined && customIdx !== null ? ' data-del-i="' + customIdx + '"' : '') + '>删除</button></span>';
  }
  // 折叠卡片：默认只显示标题行，点击展开详情
  function kbCard(type, name, summary, bodyHTML, customIdx) {
    var pending = customIdx !== undefined && customIdx !== null && customKB[type][customIdx] && customKB[type][customIdx].pending;
    return '<div class="kb-card collapsed' + (isFavorite(type, name) ? ' favorite' : '') + '">' +
      '<div class="kb-head"><span class="kb-htitle">' + esc(name) + (pending ? '<span class="kb-pending">待补充</span>' : '') + '</span>' +
      (summary ? '<span class="kb-summary">' + esc(summary) + '</span>' : '') +
      cardActions(type, name, customIdx) +
      '<span class="kb-toggle">▸</span></div>' +
      '<div class="kb-body">' + bodyHTML + '</div></div>';
  }
  function diseaseCard(d, customIdx) {
    var body = (d.alias ? '<div class="kb-row"><b>中医病名/相关</b>　' + esc(d.alias) + '</div>' : '');
    (d.syndromes || []).forEach(function (s) {
      body += '<div class="kb-syn"><div class="kb-syn-name">' + esc(s.name) + '</div>' +
        (s.symptoms ? '<div class="kb-row"><b>症状</b>　' + esc(s.symptoms) + '</div>' : '') +
        (s.tongue ? '<div class="kb-row"><b>舌象</b>　' + esc(s.tongue) + '</div>' : '') +
        (s.pulse ? '<div class="kb-row"><b>脉象</b>　' + esc(s.pulse) + '</div>' : '') +
        (s.treatment ? '<div class="kb-row"><b>治法</b>　' + esc(s.treatment) + '</div>' : '') +
        (s.formulas ? '<div class="kb-row"><b>代表方</b>　' + esc(s.formulas) + '</div>' : '') +
        '</div>';
    });
    if (d.note) body += '<div class="kb-row">' + esc(d.note).replace(/\n/g, '<br>') + '</div>';
    var summary = (d.alias || '') + ((d.syndromes || []).length ? '（' + d.syndromes.length + '个证型）' : '');
    return kbCard('diseases', d.name, summary, body, customIdx);
  }
  function syndromeCard(s, customIdx) {
    var body = (s.symptoms ? '<div class="kb-row"><b>证候表现</b>　' + esc(s.symptoms) + '</div>' : '') +
      (s.tongue ? '<div class="kb-row"><b>舌象</b>　' + esc(s.tongue) + '</div>' : '') +
      (s.pulse ? '<div class="kb-row"><b>脉象</b>　' + esc(s.pulse) + '</div>' : '') +
      (s.treatment ? '<div class="kb-row"><b>治法</b>　' + esc(s.treatment) + '</div>' : '') +
      (s.formulas ? '<div class="kb-row"><b>代表方</b>　' + esc(s.formulas) + '</div>' : '') +
      (s.note ? '<div class="kb-row"><b>辨证说明</b>　' + esc(s.note) + '</div>' : '') +
      (s.source ? '<div class="kb-row hint">来源：' + esc(s.source) + '</div>' : '');
    return kbCard('syndromes', s.name, s.symptoms || s.note || '', body, customIdx);
  }
  function signCard(s, customIdx) {
    var body = '<div class="kb-row"><b>指向</b>　' + esc(s.indicates) + '</div>' +
      (s.related ? '<div class="kb-row"><b>说明</b>　' + esc(s.related) + '</div>' : '') +
      (s.formulas ? '<div class="kb-row"><b>常考虑方</b>　' + esc(s.formulas) + '</div>' : '');
    return kbCard('signs', s.term, (s.category || '') + '　' + (s.indicates || ''), body, customIdx);
  }
  function herbCard(h, customIdx) {
    var body = (h.parent ? '<div class="kb-row"><b>母药 / 炮制</b>　' + esc(h.parent + ' · ' + (h.processing || '炮制品')) + '</div>' : '') +
      (h.nature ? '<div class="kb-row"><b>性味归经</b>　' + esc(h.nature) + '</div>' : '') +
      (h.effect ? '<div class="kb-row"><b>功效</b>　' + esc(h.effect) + '</div>' : '') +
      (h.usage ? '<div class="kb-row"><b>用法用量</b>　' + esc(h.usage) + '</div>' : '') +
      (h.caution ? '<div class="kb-row"><b>使用注意</b>　' + esc(h.caution) + '</div>' : '') +
      (h.classic ? '<div class="kb-row"><b>说明</b>　' + esc(h.classic) + '</div>' : '') +
      (h.source ? '<div class="kb-row hint">来源：' + esc(h.source) + '</div>' : '');
    var children = allHerbEntries().filter(function (x) { return x.parent === h.name; });
    if (children.length) {
      body += '<div class="kb-syn"><div class="kb-syn-name">炮制品与附药（' + children.length + '）</div>' + children.map(function (x) {
        return '<div class="kb-row"><b>' + esc(x.name) + '</b>　' + esc((x.processing ? x.processing + ' · ' : '') + (x.effect || '')) + '</div>';
      }).join('') + '</div>';
    }
    return kbCard('herbs', h.name, (h.dosage ? h.dosage + '　' : '') + (h.effect || '').slice(0, 24), body, customIdx);
  }
  function formulaCard(f, customIdx) {
    var body = (f.composition ? '<div class="kb-row"><b>组成</b>　' + esc(f.composition) + '</div>' : '') +
      (f.effect ? '<div class="kb-row"><b>功用</b>　' + esc(f.effect) + '</div>' : '') +
      (f.indications ? '<div class="kb-row"><b>主治</b>　' + esc(f.indications) + '</div>' : '') +
      (f.classic ? '<div class="kb-row"><b>证治机理</b>　' + esc(f.classic) + '</div>' : '') +
      (f.source ? '<div class="kb-row hint">来源：' + esc(f.source) + '</div>' : '');
    return kbCard('formulas', f.name, f.effect || '', body, customIdx);
  }
  function westernCard(w, customIdx) {
    return kbCard('western', w.name, (w.brief || '').slice(0, 30),
      (w.brief ? '<div class="kb-row">' + esc(w.brief) + '</div>' : ''), customIdx);
  }
  function drugCard(d, customIdx) {
    var body = (d.alias ? '<div class="kb-row"><b>别名/商品名</b>　' + esc(d.alias) + '</div>' : '') +
      (d.usage ? '<div class="kb-row"><b>用途</b>　' + esc(d.usage) + '</div>' : '') +
      (d.note ? '<div class="kb-row"><b>注意</b>　' + esc(d.note) + '</div>' : '');
    return kbCard('drugs', d.name, (d.category || '') + '　' + (d.usage || '').slice(0, 22), body, customIdx);
  }
  function labCard(l, customIdx) {
    var body = (l.normal ? '<div class="kb-row"><b>正常范围</b>　' + esc(l.normal) + '</div>' : '') +
      (l.meaning ? '<div class="kb-row"><b>临床意义</b>　' + esc(l.meaning) + '</div>' : '');
    return kbCard('labs', l.term, (l.category || '') + '　正常：' + (l.normal || ''), body, customIdx);
  }
  function symptomCard(s, customIdx) {
    var body = (s.meaning ? '<div class="kb-row"><b>含义</b>　' + esc(s.meaning) + '</div>' : '') +
      (s.related ? '<div class="kb-row"><b>常见方向</b>　' + esc(s.related) + '</div>' : '');
    return kbCard('symptoms', s.term, (s.meaning || '').slice(0, 24), body, customIdx);
  }
  function pairCard(p, customIdx) {
    var body = (p.effect ? '<div class="kb-row"><b>伍用功能</b>　' + esc(p.effect) + '</div>' : '') +
      (p.indications ? '<div class="kb-row"><b>主治</b>　' + esc(p.indications) + '</div>' : '') +
      (p.usage ? '<div class="kb-row"><b>常用量</b>　' + esc(p.usage) + '</div>' : '') +
      (p.classic ? '<div class="kb-row"><b>经验</b>　' + esc(p.classic) + '</div>' : '') +
      (p.source ? '<div class="kb-row hint">来源：' + esc(p.source) + '</div>' : '');
    return kbCard('pairs', pairName(p), p.cat || '', body, customIdx);
  }

  function renderKBResults() {
    var q = kbState.q.trim().toLowerCase();
    var tab = kbState.tab;
    var out = '';
    var total = 0;

    function matchText() {
      var args = Array.prototype.slice.call(arguments);
      if (!q) return true;
      return args.some(function (s) { return s && String(s).toLowerCase().indexOf(q) >= 0; });
    }
    function matchPY(py, name) {
      if (!q) return true;
      py = py || (name ? toPy(name) : '') || '';
      return (py && py.indexOf(q) === 0) || (name && name.toLowerCase().indexOf(q) >= 0);
    }

    // 按教材大分类（条目的 cat 字段）分组输出；无分类的归入「其他」
    function emitGroup(entries, cardFn) {
      var order = [], map = {};
      entries.forEach(function (e) {
        var c = e.x.cat || '其他';
        if (!map[c]) { map[c] = []; order.push(c); }
        map[c].push(e);
      });
      order.forEach(function (c) {
        out += '<div class="kb-cat">' + esc(c) + '（' + map[c].length + '）</div>';
        map[c].forEach(function (e) {
          out += cardFn(e.x, e.ci);
          total++;
        });
      });
    }

    var showTypeHead = (tab === '全部' || tab === '我的添加' || tab === '收藏');
    var TYPE_DEFS = [
      { tab: '疾病', label: '疾病（中医）', card: diseaseCard,
        builtins: function () {
          return vis(DISEASES, 'diseases').filter(function (d) {
            var synNames = (d.syndromes || []).map(function (s) { return s.name; }).join(' ');
            return matchText(d.name, d.alias, synNames, d.py);
          }).map(function (x) { return { x: x }; });
        },
        customs: function () {
          var r = [];
          customKB.diseases.forEach(function (d, i) {
            if (matchText(d.name, d.alias, d.note)) r.push({ x: d, ci: i });
          });
          return r;
        } },
      { tab: '证型', label: '证型（中医诊断学）', card: syndromeCard,
        builtins: function () {
          return vis(SYNDROMES, 'syndromes').filter(function (s) {
            return matchPY(s.py, s.name) || matchText(s.symptoms, s.note, s.cat);
          }).map(function (x) { return { x: x }; });
        },
        customs: function () {
          var r = [];
          customKB.syndromes.forEach(function (s, i) {
            if (matchPY(s.py, s.name) || matchText(s.symptoms, s.note)) r.push({ x: s, ci: i });
          });
          return r;
        } },
      { tab: '舌脉', label: '舌脉', card: signCard,
        builtins: function () {
          return vis(SIGNS, 'signs').filter(function (s) {
            return matchText(s.term, s.indicates);
          }).map(function (x) { return { x: x }; });
        },
        customs: function () {
          var r = [];
          customKB.signs.forEach(function (s, i) {
            if (matchText(s.term, s.indicates, s.related)) r.push({ x: s, ci: i });
          });
          return r;
        } },
      { tab: '中药', label: '中药', card: herbCard,
        builtins: function () {
          return allHerbEntries().filter(function (h) {
            return matchPY(h.py, h.name) || (q && h.effect && h.effect.indexOf(q) >= 0);
          }).map(function (x) { return { x: x }; });
        },
        customs: function () {
          var r = [];
          customKB.herbs.forEach(function (h, i) {
            if (matchPY(h.py, h.name)) r.push({ x: h, ci: i });
          });
          return r;
        } },
      { tab: '方剂', label: '方剂', card: formulaCard,
        builtins: function () {
          return vis(FORMULAS, 'formulas').filter(function (f) {
            return matchPY(f.py, f.name) || (q && (f.composition || '').indexOf(q) >= 0);
          }).map(function (x) { return { x: x }; });
        },
        customs: function () {
          var r = [];
          customKB.formulas.forEach(function (f, i) {
            if (matchPY(f.py, f.name)) r.push({ x: f, ci: i });
          });
          return r;
        } },
      { tab: '西医诊断', label: '西医诊断', card: westernCard,
        builtins: function () {
          return vis(WESTERN, 'western').filter(function (w) {
            return matchPY(w.py, w.name) || (q && w.brief && w.brief.indexOf(q) >= 0);
          }).map(function (x) { return { x: x }; });
        },
        customs: function () {
          var r = [];
          customKB.western.forEach(function (w, i) {
            if (matchPY(w.py, w.name)) r.push({ x: w, ci: i });
          });
          return r;
        } },
      { tab: '西药', label: '西药', card: drugCard,
        builtins: function () {
          return vis(DRUGS, 'drugs').filter(function (d) {
            return matchPY(d.py, d.name) || matchText(d.alias, d.usage, d.category);
          }).map(function (x) { return { x: x }; });
        },
        customs: function () {
          var r = [];
          customKB.drugs.forEach(function (d, i) {
            if (matchPY(d.py, d.name) || matchText(d.alias)) r.push({ x: d, ci: i });
          });
          return r;
        } },
      { tab: '检验', label: '检验', card: labCard,
        builtins: function () {
          return vis(LABS, 'labs').filter(function (l) {
            return matchText(l.term, l.alias, l.normal, l.meaning);
          }).map(function (x) { return { x: x }; });
        },
        customs: function () {
          var r = [];
          customKB.labs.forEach(function (l, i) {
            if (matchText(l.term, l.alias)) r.push({ x: l, ci: i });
          });
          return r;
        } },
      { tab: '症状', label: '症状', card: symptomCard,
        builtins: function () {
          return vis(SYMPTOMS, 'symptoms').filter(function (s) {
            return matchText(s.term, s.alias, s.meaning, s.related);
          }).map(function (x) { return { x: x }; });
        },
        customs: function () {
          var r = [];
          customKB.symptoms.forEach(function (s, i) {
            if (matchText(s.term, s.alias)) r.push({ x: s, ci: i });
          });
          return r;
        } },
      { tab: '对药', label: '对药', card: pairCard,
        builtins: function () {
          return vis(PAIRS, 'pairs').filter(function (p) {
            return matchText(p.a, p.b, p.effect, p.source, p.cat) || (q && (toPy(p.a + p.b) || '').indexOf(q) === 0);
          }).map(function (x) { return { x: x }; });
        },
        customs: function () {
          var r = [];
          customKB.pairs.forEach(function (p, i) {
            if (matchText(p.a, p.b, p.effect, p.source)) r.push({ x: p, ci: i });
          });
          return r;
        } }
    ];

    TYPE_DEFS.forEach(function (def) {
      var includeBuiltin = (tab === '全部' || tab === def.tab || tab === '收藏');
      var includeCustom = (tab === '全部' || tab === '我的添加' || tab === '收藏');
      if (!includeBuiltin && !includeCustom) return;
      var entries = [];
      if (includeBuiltin) entries = entries.concat(def.builtins());
      if (includeCustom) entries = entries.concat(def.customs());
      var type = { '疾病': 'diseases', '证型': 'syndromes', '舌脉': 'signs', '中药': 'herbs', '方剂': 'formulas', '西医诊断': 'western', '西药': 'drugs', '检验': 'labs', '症状': 'symptoms', '对药': 'pairs' }[def.tab];
      var mergedEntries = [];
      entries.forEach(function (entry) {
        var key = normalizedEntryKey(type, entry.x);
        var existing = mergedEntries.find(function (x) { return normalizedEntryKey(type, x.x) === key; });
        if (existing) {
          existing.x = mergeEntry(existing.x, entry.x);
          if (entry.ci !== undefined) existing.ci = entry.ci;
        } else {
          mergedEntries.push({ x: entry.x, ci: entry.ci });
        }
      });
      mergedEntries.forEach(function (entry) {
        var key = normalizedEntryKey(type, entry.x);
        customKB[type].forEach(function (custom, i) {
          if (normalizedEntryKey(type, custom) === key) {
            entry.x = mergeEntry(entry.x, custom);
            entry.ci = i;
          }
        });
      });
      entries = mergedEntries;
      if (tab === '收藏') entries = entries.filter(function (entry) {
        return isFavorite(type, entryKey(type, entry.x));
      });
      if (!entries.length) return;
      if (showTypeHead) out += '<div class="kb-type-head">' + def.label + '</div>';
      emitGroup(entries, def.card);
    });

    if (!total) {
      var emptyText = tab === '收藏' && !q ? '暂无收藏知识' : (q ? '没有找到「' + esc(kbState.q) + '」相关内容<br>可点击上方「添加我的知识」把它录入你的知识库' : '输入关键词开始查询');
      out = '<div class="empty">' + emptyText + '</div>';
    }
    document.getElementById('kbResults').innerHTML = out;

    Array.prototype.forEach.call(document.querySelectorAll('[data-fav-type]'), function (el) {
      el.onclick = function (e) {
        e.stopPropagation();
        var favorite = toggleFavorite(el.dataset.favType, el.dataset.favName);
        el.textContent = favorite ? '已收藏' : '收藏';
        el.classList.toggle('active', favorite);
        el.closest('.kb-card').classList.toggle('favorite', favorite);
        toast(favorite ? '已收藏，病例中的该词条将显示金色高亮' : '已取消收藏');
        if (!favorite && kbState.tab === '收藏') renderKBResults();
      };
    });

    // 卡片点击标题行展开/收起
    Array.prototype.forEach.call(document.querySelectorAll('.kb-card .kb-head'), function (el) {
      el.onclick = function () {
        el.parentElement.classList.toggle('collapsed');
      };
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-del-type]'), function (el) {
      el.onclick = function (e) {
        e.stopPropagation();
        var type = el.dataset.delType;
        var name = el.dataset.delName;
        var isCustom = el.dataset.delI !== undefined && el.dataset.delI !== '';
        var msg = isCustom
          ? '删除这条自定义知识「' + name + '」？'
          : '「' + name + '」是内置条目，删除后将不再显示（如需找回可用「添加我的知识」重新录入）。确定删除？';
        uiConfirm(msg, function () {
          if (isCustom) {
            customKB[type].splice(Number(el.dataset.delI), 1);
          } else {
            if (customKB.suppress.indexOf(type + '|' + name) < 0) customKB.suppress.push(type + '|' + name);
          }
          persistKB();
          TERM_INDEX = null;
          TREAT_INDEX = null;
          renderKBResults();
        });
      };
    });
    // 编辑（内置条目编辑后存为个人版本覆盖；自定义条目直接改）
    Array.prototype.forEach.call(document.querySelectorAll('[data-edit-type]'), function (el) {
      el.onclick = function (e) {
        e.stopPropagation();
        var type = el.dataset.editType;
        var name = el.dataset.editName;
        var obj, target = { host: el.closest('.kb-card') };
        if (el.dataset.editIdx !== undefined && el.dataset.editIdx !== '') {
          target.customIdx = Number(el.dataset.editIdx);
          obj = customKB[type][target.customIdx];
        } else {
          var builtin = { diseases: DISEASES, syndromes: SYNDROMES, signs: SIGNS, herbs: HERBS, formulas: FORMULAS, western: WESTERN, drugs: DRUGS, labs: LABS, symptoms: SYMPTOMS, pairs: PAIRS }[type];
          for (var i = 0; i < builtin.length; i++) {
            if (entryKey(type, builtin[i]) === name) { obj = builtin[i]; break; }
          }
          target.builtinName = name;
        }
        if (obj) renderCustomForm(type, obj, target);
      };
    });
  }

  // ---------- 自定义知识（添加 / 编辑） ----------
  function renderCustomForm(presetType, presetObj, target) {
    var wrap = target && target.host ? target.host : document.getElementById('customFormWrap');
    var editing = !!(presetObj && target && !target.quickNew);
    var typeFields = {
      herbs: [['name', '药名*'], ['py', '拼音首字母（如 ch）'], ['parent', '母药（如 黄芪）'], ['processing', '炮制方式（如 盐炙）'], ['cat', '分类'], ['dosage', '常用剂量（如 10g）'], ['nature', '性味归经'], ['effect', '功效'], ['usage', '用法用量'], ['caution', '使用注意'], ['classic', '经典论述（选填）']],
      formulas: [['name', '方名*'], ['py', '拼音首字母（如 xcht）'], ['cat', '分类'], ['composition', '组成及剂量（如：柴胡12g 黄芩9g……）'], ['effect', '功用'], ['indications', '主治'], ['classic', '证治机理'], ['source', '出处']],
      diseases: [['name', '病名*'], ['alias', '中医病名/别名'], ['note', '内容（证型、症状、方药等，自由记录）']],
      syndromes: [['name', '证型名*'], ['py', '拼音首字母'], ['cat', '分类'], ['symptoms', '证候表现'], ['tongue', '舌象'], ['pulse', '脉象'], ['treatment', '治法'], ['formulas', '代表方'], ['note', '辨证说明'], ['source', '出处']],
      signs: [['term', '舌象/脉象*'], ['category', '类别（舌象 或 脉象）'], ['indicates', '指向证候'], ['related', '说明'], ['formulas', '常考虑方']],
      western: [['name', '西医病名*'], ['py', '拼音首字母（如 tnb）'], ['cat', '分类'], ['brief', '解释（诊断要点、注意等）']],
      drugs: [['name', '西药名*'], ['py', '拼音首字母（如 amxl）'], ['alias', '别名/商品名'], ['category', '类别（如 降压/降糖/抗生素）'], ['usage', '用途'], ['note', '注意事项']],
      labs: [['term', '指标名*'], ['alias', '别名（如 血氧）'], ['category', '类别（如 血液检查）'], ['normal', '正常范围'], ['meaning', '临床意义']],
      symptoms: [['term', '症状名*'], ['alias', '别名/口语说法（如 嗓子痛）'], ['meaning', '含义'], ['related', '常见证候方向']],
      pairs: [['a', '第一味药*'], ['b', '第二味药*'], ['cat', '分类'], ['effect', '配伍说明'], ['indications', '主治'], ['usage', '常用量'], ['classic', '配伍经验'], ['source', '出处']]
    };
    var typeNames = { herbs: '中药', formulas: '方剂', diseases: '疾病', syndromes: '证型', signs: '舌脉', western: '西医诊断', drugs: '西药', labs: '检验', symptoms: '症状', pairs: '对药' };

    // 编辑内置疾病时，把结构化证型转为文本方便修改
    var preObj = presetObj ? JSON.parse(JSON.stringify(presetObj)) : null;
    if (preObj && presetType === 'diseases' && (preObj.syndromes || []).length && !preObj.note) {
      preObj.note = preObj.syndromes.map(function (s) {
        return '【' + s.name + '】' + (s.symptoms || '') +
          '　舌脉：' + [s.tongue, s.pulse].filter(Boolean).join('，') +
          '　治法：' + (s.treatment || '') + '　方：' + (s.formulas || '');
      }).join('\n');
    }

    wrap.innerHTML =
      '<div class="card"><h2>' + (editing ? '编辑知识（' + typeNames[presetType] + '）' : '添加我的知识') + '</h2>' +
      (editing && target.builtinName ? '<p class="hint">这是内置条目，保存后将生成你的个人版本并覆盖原条目。</p>' : '') +
      '<div class="field"><label>类型</label><select id="ckType"' + (editing ? ' disabled' : '') + '>' +
      Object.keys(typeNames).map(function (k) { return '<option value="' + k + '"' + (presetType === k ? ' selected' : '') + '>' + typeNames[k] + '</option>'; }).join('') +
      '</select></div><div id="ckFields"></div>' +
      '<div class="data-row"><button id="ckSave">' + (editing ? '保存修改' : '保存到我的知识库') + '</button>' +
      '<button class="secondary" id="ckCancel">取消</button></div></div>';

    var typeSel = document.getElementById('ckType');
    function drawFields() {
      var fields = typeFields[typeSel.value];
      document.getElementById('ckFields').innerHTML = fields.map(function (f) {
        var val = preObj ? (preObj[f[0]] || '') : '';
        if (['note', 'related', 'composition', 'indications', 'classic', 'brief', 'usage', 'meaning', 'symptoms', 'caution', 'effect'].indexOf(f[0]) >= 0) {
          return '<div class="field"><label>' + f[1] + '</label><textarea data-ck="' + f[0] + '" rows="3">' + esc(val) + '</textarea></div>';
        }
        return '<div class="field"><label>' + f[1] + '</label><input data-ck="' + f[0] + '" value="' + esc(val) + '"></div>';
      }).join('');
    }
    typeSel.onchange = drawFields;
    drawFields();
    if (target && target.host) wrap.classList.add('kb-inline-edit');

    function restoreResults() {
      if (target && target.quick) {
        target.overlay.remove();
        var quickY = window.scrollY;
        route();
        requestAnimationFrame(function () { window.scrollTo(0, quickY); });
        return;
      }
      var y = window.scrollY;
      renderKBResults();
      requestAnimationFrame(function () { window.scrollTo(0, y); });
    }
    document.getElementById('ckCancel').onclick = function () {
      if (target && target.quick) target.overlay.remove();
      else if (target && target.host) restoreResults();
      else wrap.innerHTML = '';
    };
    document.getElementById('ckSave').onclick = function () {
      var type = typeSel.value;
      var obj = preObj ? JSON.parse(JSON.stringify(preObj)) : {};
      var hasName = false;
      Array.prototype.forEach.call(wrap.querySelectorAll('[data-ck]'), function (el) {
        obj[el.dataset.ck] = el.value.trim();
        if (el.dataset.ck === 'name' || el.dataset.ck === 'term') hasName = !!el.value.trim();
      });
      if (type === 'pairs') hasName = !!(obj.a && obj.b);
      if (!hasName) { toast('请至少填写名称'); return; }
      if (type === 'diseases' && !obj.syndromes) obj.syndromes = [];
      delete obj.pending;

      if (editing && target.customIdx !== undefined && target.customIdx !== null) {
        customKB[type][target.customIdx] = obj;
      } else if (editing && target.builtinName) {
        if (customKB.suppress.indexOf(type + '|' + target.builtinName) < 0) {
          customKB.suppress.push(type + '|' + target.builtinName);
        }
        var sameIdx = -1;
        customKB[type].forEach(function (x, i) {
          if (entryKey(type, x) === entryKey(type, obj)) sameIdx = i;
        });
        if (sameIdx >= 0) customKB[type][sameIdx] = obj;
        else customKB[type].push(obj);
      } else {
        customKB[type].push(obj);
      }
      persistKB();
      TERM_INDEX = null;
      TREAT_INDEX = null;
      wrap.innerHTML = '';
      if (target && target.quick) restoreResults();
      else {
        kbState.tab = editing ? kbState.tab : '我的添加';
        if (editing) restoreResults();
        else renderKB();
      }
      toast('已保存');
    };
  }

  // ---------- 导出 / 导入 ----------
  function makeBackupData() {
    return {
      app: 'tcm-clinic-notes',
      version: 3,
      exportedAt: new Date().toISOString(),
      patients: patients,
      customKB: customKB,
      favoriteKB: favoriteKB,
      groups: groupRegistry
    };
  }
  function exportData() {
    var data = makeBackupData();
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    var t = new Date();
    a.href = URL.createObjectURL(blob);
    a.download = '跟诊病例备份-' + t.getFullYear() + pad(t.getMonth() + 1) + pad(t.getDate()) + '.json';
    a.click();
    URL.revokeObjectURL(a.href);
  }

  // 同人识别：优先使用出生日期；缺少生日时以姓名、性别和动态年龄辅助判断
  function samePerson(a, b) {
    if (!a.name || a.name.trim() !== (b.name || '').trim()) return false;
    if (a.gender && b.gender && a.gender !== b.gender) return false;
    if (a.birthDate && b.birthDate && !a.birthDateApprox && !b.birthDateApprox) return a.birthDate === b.birthDate;
    var ageA = parseFloat(displayAge(a)), ageB = parseFloat(displayAge(b));
    if (!isNaN(ageA) && !isNaN(ageB) && Math.abs(ageA - ageB) > 2) return false;
    return true;
  }
  // 就诊记录判重：id 相同，或就诊日期相同且病情记录/诊断内容一致
  function sameVisit(x, y) {
    if (x.id && y.id && x.id === y.id) return true;
    if (!x.visitDate || x.visitDate !== y.visitDate) return false;
    var cx = (x.condition || '') + (x.tcmDiagnosis || '') + (x.prescriptionNote || '');
    var cy = (y.condition || '') + (y.tcmDiagnosis || '') + (y.prescriptionNote || '');
    return cx === cy;
  }
  // 把就诊记录并入目标患者，返回新增条数
  function mergeVisits(target, incoming) {
    var added = 0;
    (incoming || []).forEach(function (nv) {
      var index = -1;
      target.visits.forEach(function (ov, i) { if (sameVisit(ov, nv)) index = i; });
      if (index < 0) {
        if (!nv.id) nv.id = uid();
        target.visits.push(nv);
        added++;
      } else if ((nv.updatedAt || 0) > (target.visits[index].updatedAt || 0)) {
        target.visits[index] = nv;
      }
    });
    return added;
  }

  function mergeBackupData(data) {
    if (!data || !Array.isArray(data.patients)) throw new Error('bad');
    var stats = { newP: 0, mergedP: 0, addedV: 0, skippedV: 0, addKB: 0, updatedKB: 0 };
    data.patients.forEach(function (p) {
      if (!p.id || !p.name) { return; }
      var totalV = (Array.isArray(p.visits) ? p.visits : []).length;
      p.visits = (Array.isArray(p.visits) ? p.visits : []).map(migrateVisit);
      ensureApproximateBirthDate(p);
      p.folders = Array.isArray(p.folders) ? p.folders : (p.folder ? [p.folder] : []);
      var target = findPatient(p.id);
      if (!target) target = patients.find(function (x) { return samePerson(x, p); }) || null;
      if (target) {
        var added = mergeVisits(target, p.visits);
        ['birthDate', 'birthDateApprox', 'age', 'gender', 'note', 'address'].forEach(function (field) {
          if (!target[field] && p[field]) target[field] = p[field];
        });
        patientFolders(p).forEach(function (f) { addToGroup(target, f); });
        if (added > 0) { stats.mergedP++; stats.addedV += added; }
        stats.skippedV += totalV - added;
      } else {
        patients.push(p);
        stats.newP++;
        stats.addedV += totalV;
      }
    });
    if (Array.isArray(data.favoriteKB)) {
      data.favoriteKB.forEach(function (key) {
        if (typeof key === 'string' && favoriteKB.indexOf(key) < 0) favoriteKB.push(key);
      });
      localStorage.setItem(LS_KB_FAVORITES, JSON.stringify(favoriteKB));
    }
    if (data.customKB) {
      ['herbs', 'formulas', 'diseases', 'syndromes', 'signs', 'western', 'drugs', 'labs', 'symptoms', 'pairs'].forEach(function (k) {
        (data.customKB[k] || []).forEach(function (item) {
          var found = -1;
          customKB[k].forEach(function (x, i) {
            if (normalizedEntryKey(k, x) === normalizedEntryKey(k, item)) found = i;
          });
          if (found >= 0) {
            customKB[k][found] = mergeEntry(customKB[k][found], item);
            stats.updatedKB++;
          } else {
            customKB[k].push(item);
            stats.addKB++;
          }
        });
        customKB[k] = mergeKB([customKB[k]], k);
      });
      (data.customKB.suppress || []).forEach(function (s) {
        if (customKB.suppress.indexOf(s) < 0) customKB.suppress.push(s);
      });
    }
    TERM_INDEX = null;
    TREAT_INDEX = null;
    (data.groups || []).forEach(function (g) {
      if (groupRegistry.indexOf(g) < 0) groupRegistry.push(g);
    });
    persistGroups();
    persist();
    persistKB();
    return stats;
  }
  function importData(e) {
    var file = e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var stats = mergeBackupData(JSON.parse(reader.result));
        uiAlert('导入完成：\n· 新建患者 ' + stats.newP + ' 人\n· 合并到已有患者 ' + stats.mergedP + ' 人（新增就诊 ' + stats.addedV + ' 条）' +
          (stats.skippedV ? '\n· 跳过已存在的就诊记录 ' + stats.skippedV + ' 条' : '') +
          (stats.addKB ? '\n· 新增自定义知识 ' + stats.addKB + ' 条' : '') +
          (stats.updatedKB ? '\n· 合并更新自定义知识 ' + stats.updatedKB + ' 条' : ''));
        route();
      } catch (err) {
        uiAlert('导入失败：文件格式不正确');
      }
      e.target.value = '';
    };
    reader.readAsText(file);
  }

  window.TCMApp = {
    getPatient: findPatient,
    makeBackupData: makeBackupData,
    mergeBackupData: mergeBackupData,
    persist: persist,
    allHerbEntries: allHerbEntries,
    allFormulaEntries: allFormulaEntries,
    findHerb: findHerb,
    herbUsage: herbUsage,
    toast: toast,
    route: route
  };

  // ---------- 路由 ----------
  function route() {
    Array.prototype.forEach.call(document.querySelectorAll('.herb-drag-clone, .archive-date-overlay'), function (el) { el.remove(); });
    hidePop();
    var h = location.hash || '#/';
    if (h.indexOf('#/archive') !== 0 && archiveNavigation.active) {
      archiveNavigation.restore = true;
      archiveNavigation.active = false;
    }
    var m;
    var restoreArchivePosition = h.indexOf('#/archive') === 0 && archiveNavigation.restore;
    try {
      if ((m = h.match(/^#\/visit\/([^/]+)\/([^/]+)/))) {
        renderVisitEditor(m[1], m[2]);
      } else if ((m = h.match(/^#\/patient\/([^/]+)/))) {
        renderPatient(m[1]);
      } else if (h.indexOf('#/archive') === 0) {
        renderArchive();
      } else if (h.indexOf('#/kb') === 0) {
        renderKB();
      } else if (h.indexOf('#/data') === 0) {
        renderData();
      } else {
        renderPatientList();
      }
    } catch (err) {
      if (window.console && console.error) console.error(err);
      setStatus('页面出错了：' + err.message + '（请截图告诉我）');
    }
    if (!restoreArchivePosition) window.scrollTo(0, 0);
  }

  window.addEventListener('pagehide', persist);
  window.addEventListener('hashchange', route);
  route();
})();
