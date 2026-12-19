const messages = {
  ppe: ["فعّل الحماية الفردية أولًا.", "Activer les EPI.", "Enable PPE first."],
  location: [
    "انقل العينة إلى CHM قبل سحب جزء منها.",
    "Acheminer le flacon vers CHM.",
    "Deliver the bottle to CHM.",
  ],
  identity: [
    "يلزم فحص الهوية وقبول العينة المطابقة قبل أخذ الجزأين.",
    "Contrôler et accepter le bon flacon avant les deux prises.",
    "Check and accept the correct bottle before both portions.",
  ],
  stock: [
    "لا يكفي الرصيد لجزء جديد.",
    "Volume restant insuffisant.",
    "Insufficient sample left.",
  ],
  first: [
    "ثُبتت النقطة الأولى. اشطف واختر منظّمًا آخر.",
    "Premier point acquis. Rincer et choisir un autre tampon.",
    "First point saved. Rinse and select another buffer.",
  ],
  sameBuffer: [
    "يتطلب حساب الميل قيمتين مختلفتين.",
    "Deux points distincts sont nécessaires.",
    "Two different buffer values are required.",
  ],
  clearFirst: [
    "ابدأ معايرة جديدة من قائمة تغيير القطب قبل تغيير النقطتين.",
    "Lancer un nouvel étalonnage via le menu électrode.",
    "Start a fresh calibration in the electrode menu.",
  ],
  calibration: [
    "اختر نقطتي معايرة تحيطان بالمجال المتوقع.",
    "Encadrer la plage avec deux tampons.",
    "Bracket the expected range with two buffers.",
  ],
  calibrated: [
    "اكتملت المعايرة. افحص محلول التحقّق المستقل.",
    "Étalonnage établi. Mesurer le contrôle.",
    "Calibrated. Measure an independent check.",
  ],
  slope: [
    "ميل القطب خارج حدود التمرين. راجع الجهاز ثم أعد المعايرة.",
    "Pente hors limites. Vérifier la sonde et réétalonner.",
    "Slope out of range. Check probe and recalibrate.",
  ],
  range: [
    "نقطتا المعايرة لا تحيطان بكامل المجال المتوقع للعينة.",
    "Plage attendue non encadrée.",
    "Calibration does not bracket the expected range.",
  ],
  rinseFirst: [
    "ارفع القطب واشطفه قبل كل غمر جديد.",
    "Lever et rincer avant chaque immersion.",
    "Lift and rinse before each immersion.",
  ],
  rinsed: [
    "القطب جاهز. اختر المحلول التالي.",
    "Choisir la solution suivante.",
    "Select the next solution.",
  ],
  immersed: [
    "راقب تغيّر الجهد ثم ثبّت القراءة عند الاستقرار.",
    "Observer le potentiel et enregistrer à stabilité.",
    "Observe the potential. Record when stable.",
  ],
  empty: [
    "اغمر القطب في المحلول أولًا.",
    "Immerger la sonde.",
    "Immerse the probe first.",
  ],
  unstable: [
    "محاولة مبكرة. انتظر الاستقرار ثم ثبّت قراءة الجزء نفسه.",
    "Trop tôt. Attendre la stabilité puis réessayer.",
    "Too early. Wait until stable and record this same portion.",
  ],
  sealed: [
    "سُجّلت قراءة هذا الجزء. اشطف قبل الجزء التالي.",
    "Prise déjà mesurée. Rincer avant la suivante.",
    "Already recorded. Rinse before the next portion.",
  ],
  verified: [
    "اجتاز التحقّق حدود التمرين. بدأت سلسلة جديدة.",
    "Contrôle accepté. Nouvelle série.",
    "Check passed. A new series has started.",
  ],
  noCheck: [
    "يلزم تحقّق مستقل بعد المعايرة وقبل قراءتي العينة.",
    "Contrôle requis avant les deux mesures.",
    "An independent check must precede both samples.",
  ],
  deviation: [
    "انحراف التحقّق يتجاوز 0.05. علّق النتيجة وتحرّ عن السبب.",
    "Erreur du contrôle supérieure à 0,05. Suspendre et examiner.",
    "Check error exceeds 0.05. Hold and investigate.",
  ],
  outside: [
    "قراءة خارج مجال المعايرة.",
    "Mesure hors étalonnage.",
    "Reading outside calibration interval.",
  ],
  measured: [
    "سُجّلت قراءة جزء من العينة.",
    "Mesure enregistrée.",
    "Sample reading recorded.",
  ],
  duplicate: [
    "يلزم قياس جزأين جديدين بعد آخر تحقّق مقبول.",
    "Deux prises après le dernier contrôle accepté.",
    "Two fresh portions after the latest valid check are required.",
  ],
  spread: [
    "فرق القراءتين أكبر من 0.05.",
    "Écart supérieur à 0,05.",
    "Pair difference exceeds 0.05.",
  ],
  ready: [
    "الأدلة مكتملة لإصدار نتيجة التدريب.",
    "Preuves suffisantes pour le résultat simulé.",
    "Evidence sufficient for a training report.",
  ],
  held: ["عُلّقت النتيجة", "Résultat suspendu", "Result held"],
  heldReady: [
    "عُلّقت النتيجة رغم اكتمال شروط التمرين.",
    "Suspension malgré les critères satisfaits.",
    "Held despite meeting all exercise criteria.",
  ],
  blocked: ["حُجب الإصدار", "Publication bloquée", "Release blocked"],
  issued: [
    "صدرت نتيجة التدريب",
    "Résultat simulé émis",
    "Training result issued",
  ],
  replaced: [
    "رُكّب قطب بديل. ابدأ المعايرة الجديدة.",
    "Sonde remplacée. Réétalonner.",
    "Probe replaced. Calibrate again.",
  ],
  cleared: [
    "بدأت معايرة جديدة على القطب نفسه.",
    "Nouvel étalonnage de la même sonde.",
    "New calibration on the same probe.",
  ],
  challenge: [
    "بدأ تمرين الخلل بقطب جديد. افحص الأدلة.",
    "Nouvelle sonde. Examiner les indices.",
    "Fault exercise started. Check the evidence.",
  ],
};
export const btnPHCode = (code, t) =>
  Object.hasOwn(messages, code) ? t(...messages[code]) : "PH-01";
