// High-intent legal topic landing pages (SEO phase 2).
//
// Each topic is a curated, Arabic-first hub that connects high-intent UAE
// search queries to published, citation-backed Q&A pages and existing library
// content. All `questionSlugs` MUST exist in `data/qa-content.ts` (enforced by
// tests/seo-topics.test.ts); all guide/article/infographic slugs must exist in
// their respective data modules.
//
// Compliance: these pages provide general legal awareness grounded in official
// UAE legislation, not legal advice or representation. Official Arabic text
// prevails; readers should verify with the UAE Legislation Portal or a licensed
// UAE lawyer.

export type SeoTopic = {
  slug: string;
  titleAr: string;
  titleEn: string;
  h1Ar: string;
  descriptionAr: string;
  descriptionEn: string;
  /** High-intent Arabic + English search phrases. */
  keywords: string[];
  introAr: string;
  keyPointsAr: string[];
  /** Curated Q&A seeds that make up the FAQ + related-questions blocks. */
  questionSlugs: string[];
  guideSlugs: string[];
  articleSlugs: string[];
  infographicSlugs: string[];
  relatedTopicSlugs: string[];
};

export const SEO_TOPICS: SeoTopic[] = [
  {
    slug: "property-ownership-transfer-uae",
    titleAr: "نقل ملكية العقار وتسجيل البيع في الإمارات",
    titleEn: "Property ownership transfer & registration in the UAE",
    h1Ar: "نقل ملكية العقار وتسجيل البيع في الإمارات",
    descriptionAr:
      "هل يكفي عقد البيع الخاص لنقل ملكية العقار؟ تعرّف على التسجيل لدى الجهة العقارية، من يتحمل الرسوم، ومتى يستحق الثمن وفق قانون المعاملات المدنية الاتحادي رقم 25 لسنة 2025.",
    descriptionEn:
      "UAE property ownership transfer: registration requirements, who pays transfer fees, payment timing and Civil Transactions Law (25/2025) rules, with official article citations.",
    keywords: [
      "نقل ملكية عقار الإمارات",
      "تسجيل بيع عقار دبي",
      "عقد بيع عقار خاص غير مسجل",
      "رسوم تسجيل العقار الإمارات",
      "UAE property transfer registration",
      "property sale deed UAE",
      "Civil Transactions Law 25/2025 real estate",
    ],
    introAr:
      "ينظّم قانون المعاملات المدنية الاتحادي رقم 25 لسنة 2025 الملكية العقارية والحقوق العينية، ومنها أثر عقد البيع والتسجيل لدى الجهة العقارية المختصة في الإمارة. في الممارسة الإماراتية، لا يكفي العقد الخاص وحده لإثبات الملكية ونفاذها تجاه الغير؛ إذ يُعتد بالتسجيل الرسمي، مع بقاء العقد ملزماً بين الطرفين في الالتزامات الشخصية. توضّح الأسئلة الموثّقة أدناه الأحكام المرتبطة بالتسجيل، الثمن، الرسوم، وتحديد القانون الواجب التطبيق.",
    keyPointsAr: [
      "التسجيل لدى الجهة العقارية المختصة هو الأساس لإثبات نقل الملكية تجاه الغير.",
      "العقد الخاص يُلزم البائع والمشتري بالتزامات شخصية مثل إتمام التسجيل أو التعويض.",
      "تُوزَّع تكاليف التسليم والرسوم بحسب الاتفاق والعرف التجاري المعمول به في الإمارة.",
      "يُحدَّد القانون الواجب التطبيق في نزاعات العقار بموقع العقار، ولا يُتجاوز ذلك باتفاق خاص.",
    ],
    questionSlugs: [
      "qa-uae-property-ownership-transfer-registration",
      "qa-uae-property-price-payment-timing",
      "qa-uae-sale-deferred-price-agreement",
      "qa-uae-property-sale-expenses-split",
      "qa-uae-seller-delivery-costs-property",
      "qa-uae-sale-of-anothers-property-effect",
      "qa-uae-unauthorized-agent-property-sale-ratification",
      "qa-uae-immovable-property-law-by-location",
      "qa-uae-contract-law-choice-real-estate-dispute",
      "qa-uae-offplan-contract-governing-law",
    ],
    guideSlugs: [],
    articleSlugs: [],
    infographicSlugs: [],
    relatedTopicSlugs: [
      "property-defects-warranty-uae",
      "co-ownership-common-parts-uae",
      "musataha-uae",
    ],
  },
  {
    slug: "musataha-uae",
    titleAr: "المساطحة في الإمارات: الحق، الالتزامات، والانتهاء",
    titleEn: "Musataha rights in the UAE",
    h1Ar: "المساطحة في الإمارات: الحق، الالتزامات، والانتهاء",
    descriptionAr:
      "كل ما يتعلق بحق المساطحة وفق قانون المعاملات المدنية الاتحادي رقم 25 لسنة 2025: ملكية المباني، التزامات صاحب المساطحة، الرهن والتنازل، وانتهاء الحق وردّ الأرض والمباني.",
    descriptionEn:
      "Musataha (usufruct-like development right) under UAE Civil Transactions Law 25/2025: ownership of buildings, holder obligations, transfer, termination and reversion.",
    keywords: [
      "المساطحة في الإمارات",
      "عقد مساطحة قانون المعاملات المدنية",
      "ملكية المباني في المساطحة",
      "إنهاء حق المساطحة",
      "Musataha UAE law",
      "Musataha Civil Transactions Law 25/2025",
    ],
    introAr:
      "المساطحة حق عيني يمنح صاحبه انتفاعاً بالأرض وإقامة مبانٍ أو منشآت عليها مقابل بدل، مع بقاء رقبة الأرض لمالكها. وقد نظّم قانون المعاملات المدنية الاتحادي رقم 25 لسنة 2025 أحكامها من حيث ملكية ما يُشاد، التزامات صاحب الحق، مدته، وأثر انتهائه. تجمع هذه الصفحة الأسئلة الموثّقة بأرقام المواد الرسمية لمساعدتك على فهم المركز القانوني وقت التعاقد وعند الإخلاء.",
    keyPointsAr: [
      "يملك صاحب المساطحة المباني والمنشآت التي شيّدها على الأرض خلال مدة الحق.",
      "يلتزم صاحب المساطحة بسداد المقابل وعدم تغيير غرض الاستعمال دون موافقة مالك الأرض.",
      "تُحدَّد آلية الانتهاء والتجديد والعودة بحسب العقد وأحكام القانون، وتُعرض في الأسئلة أدناه.",
      "النصوص الرسمية المنشورة على بوابة التشريعات الاتحادية هي المرجع المعتمد عند النزاع.",
    ],
    questionSlugs: [
      "qa-uae-musataha-holder-obligations",
      "qa-uae-musataha-owner-of-buildings",
      "qa-uae-musataha-right-transfer-inheritance",
      "qa-uae-musataha-mortgage-assignment-consent",
      "qa-uae-musataha-change-purpose-penalty",
      "qa-uae-musataha-no-fixed-term-termination",
      "qa-uae-musataha-fixed-term-renewal",
      "qa-uae-musataha-termination-nonpayment",
      "qa-uae-musataha-termination-by-court",
      "qa-uae-musataha-merger-of-ownership",
      "qa-uae-musataha-buildings-revert-at-expiry",
      "qa-uae-musataha-unauthorized-construction-removal",
      "qa-uae-musataha-eviction-on-expiry",
    ],
    guideSlugs: [],
    articleSlugs: [],
    infographicSlugs: [],
    relatedTopicSlugs: [
      "usufruct-vs-ownership-uae",
      "property-ownership-transfer-uae",
      "property-defects-warranty-uae",
    ],
  },
  {
    slug: "rental-contract-registration-uae",
    titleAr: "تسجيل عقد الإيجار (إيجاري وتوثيق) في الإمارات",
    titleEn: "Rental contract registration (Ejari & Tawtheeq) in the UAE",
    h1Ar: "تسجيل عقد الإيجار (إيجاري وتوثيق) في الإمارات",
    descriptionAr:
      "هل تسجيل عقد الإيجار إلزامي في الإمارات؟ تعرّف على إيجاري في دبي وتوثيق في أبوظبي، استرداد مبلغ التأمين، الإصلاحات، وحدود الإخلاء في ضوء قانون المعاملات المدنية 25/2025.",
    descriptionEn:
      "UAE lease registration: Ejari (Dubai), Tawtheeq (Abu Dhabi), deposit refund, repairs and eviction rules with official citations.",
    keywords: [
      "تسجيل عقد إيجار الإمارات",
      "إيجاري دبي",
      "توثيق أبوظبي عقد إيجار",
      "استرداد تأمين الشقة الإمارات",
      "Ejari registration Dubai",
      "Tawtheeq Abu Dhabi",
      "UAE rental contract registration",
    ],
    introAr:
      "يُعرّف قانون المعاملات المدنية الاتحادي رقم 25 لسنة 2025 الإيجار بأنه عقد يُمكّن المستأجر من الانتفاع بالعين مدة معلومة مقابل أجرة معلومة. وإلى جانب الأحكام الاتحادية، تُلزم إجراءات الإمارات بتوثيق عقد الإيجار لدى الجهة المختصة (إيجاري في دبي، وتوثيق في أبوظبي). توضّح هذه المجموعة من الأسئلة أثر التسجيل، وحقوق الطرفين في الإصلاحات والتأمين، وال limits القانونية لأي إجراء إخلاء.",
    keyPointsAr: [
      "توثيق عقد الإيجار مرجع رسمي للعلاقة الإيجارية لدى جهات الإمارة المختصة.",
      "لا يجوز الإخلاء الذاتي أو قطع الخدمات؛ الإخلاء يتم بإجراء نظامي أمام الجهة المختصة.",
      "تُحدَّد التزامات الإصلاح والصيانة وفق العقد والأحكام القانونية العامة.",
      "يُوثَّق مبلغ التأمين (الكفالة) ويُسترد وفق شروط العقد وانتهاء الالتزامات.",
    ],
    questionSlugs: [
      "qa-uae-rental-registration",
      "qa-uae-rental-deposit-refund",
      "qa-uae-rental-repairs",
      "qa-uae-rental-3day-eviction",
      "qa-uae-lease-ends-tenant-must-return",
      "qa-uae-lease-ends-tenant-must-return",
      "qa-uae-tenant-landlord-entry-notice",
    ],
    guideSlugs: ["rental-dispute-uae"],
    articleSlugs: ["uae-rental-registration-ejari-tawtheeq"],
    infographicSlugs: ["uae-lease-registration"],
    relatedTopicSlugs: [
      "tenant-landlord-obligations-uae",
      "property-ownership-transfer-uae",
      "labor-rights-uae",
    ],
  },
  {
    slug: "tenant-landlord-obligations-uae",
    titleAr: "التزامات المستأجر والمالك وتسليم العين المؤجرة",
    titleEn: "Tenant & landlord obligations in the UAE",
    h1Ar: "التزامات المستأجر والمالك وتسليم العين المؤجرة",
    descriptionAr:
      "تعديلات المستأجر، التحسينات، تعدد المستأجرين، بيع العقار المؤجر أو رهنه، وحالة تسليم العين عند انتهاء الإيجار — إجابات موثّقة بنصوص قانون المعاملات المدنية 25/2025.",
    descriptionEn:
      "Tenant alterations, improvements, joint liability, sale or mortgage of leased property and handover condition under UAE Civil Transactions Law 25/2025.",
    keywords: [
      "التزامات المستأجر الإمارات",
      "تعديلات المستأجر دون إذن المالك",
      "تعويض تحسينات المستأجر",
      "بيع العقار المؤجر الإمارات",
      "UAE tenant obligations",
      "landlord sell rented property UAE",
    ],
    introAr:
      "تترتب على عقد الإيجار التزامات متبادلة بين المالك والمستأجر طوال المدة وبعد انتهائها. وتوضّح نصوص قانون المعاملات المدنية الاتحادي رقم 25 لسنة 2025 أحكام استعمال العين، التعديلات والتحسينات، حالة التسليم، وأثر تصرّفات المالك مثل البيع أو الرهن أثناء سريان العقد. راجع الأسئلة الموثّقة أدناه للحالات العملية الشائعة.",
    keyPointsAr: [
      "لا يجوز للمستأجر إجراء تعديلات جوهرية دون إذن المالك، ويُفرَّق بين التعديلات والتحسينات.",
      "يبقى العقد سارياً في مواجهة المشتري أو المرتهن بحسب أحكام القانون وشروط التسجيل.",
      "تُحدَّد حالة إعادة العين عند الإخلاء بالعقد والاستعمال المعتاد، مع ضمان التلف غير الناتج عن الاستعمال.",
      "عند تعدد المستأجرين في عقد واحد تُحدَّد مسؤولية كل منهم وفق العقد والقواعد العامة للتضامن.",
    ],
    questionSlugs: [
      "qa-uae-tenant-return-property-condition",
      "qa-uae-tenant-unauthorized-alteration",
      "qa-uae-tenant-improvements-compensation",
      "qa-uae-tenant-holdover-rent-liability",
      "qa-uae-joint-tenants-liability-damage",
      "qa-uae-landlord-sell-rented-property",
      "qa-uae-owner-mortgage-property-right",
      "qa-uae-tenant-landlord-entry-notice",
    ],
    guideSlugs: ["rental-dispute-uae"],
    articleSlugs: ["uae-rental-registration-ejari-tawtheeq"],
    infographicSlugs: ["uae-lease-registration"],
    relatedTopicSlugs: ["rental-contract-registration-uae", "co-ownership-common-parts-uae"],
  },
  {
    slug: "co-ownership-common-parts-uae",
    titleAr: "الملكية المشتركة والأجزاء المشتركة في العمائر",
    titleEn: "Co-ownership & common parts of buildings in the UAE",
    h1Ar: "الملكية المشتركة والأجزاء المشتركة في العمائر",
    descriptionAr:
      "حصص الورثة على الشيوع، إدارة المصعد والمداخل والسطح، اشتراك الصيانة، وحدود بيع أو تأجير الحصة الشائعة وفق قانون المعاملات المدنية 25/2025.",
    descriptionEn:
      "UAE co-ownership: inherited shares, common parts (lift, entrances, roof), maintenance fees, and selling or leasing a shared share.",
    keywords: [
      "الملكية على الشيوع الإمارات",
      "الأجزاء المشتركة في العمارة",
      "اشتراك الصيانة مالك شقة",
      "بيع حصة شائعة عقار",
      "UAE co-ownership property",
      "common parts apartment building UAE",
    ],
    introAr:
      "تُثير ملكية الوحدات في العمائر ومنازعات الورثة على عقار غير مقسوم أسئلة عملية حول الحصص، إدارة المرافق المشتركة، ونفاذ تصرّف أحد الشركاء. تناولت مواد قانون المعاملات المدنية الاتحادي رقم 25 لسنة 2025 هذه المسائل، ومنها قرينة تساوي الحصص عند absence القسمة وعدم قابلية الأجزاء المشتركة للإفراز. إليك الإجابات الموثّقة.",
    keyPointsAr: [
      "عند عدم قسمة العقار الموروث تُحسب الحصص مبدئياً بنسبة متساوية ما لم يثبت خلاف ذلك.",
      "المصعد والمداخل والسطح والمرافق المشتركة تُعد ملكاً مشتركاً لا يجوز إفرازها أو بيعها منفردة.",
      "تنتقل حصة المرافق المشتركة تلقائياً مع ملكية الوحدة عند بيع الشقة.",
      "يلتزم الملاك بالمساهمة في نفقات الإدارة والصيانة وفق الحصة أو الاتفاق النظامي.",
    ],
    questionSlugs: [
      "qa-uae-co-ownership-shares-proof",
      "qa-uae-inherited-property-equal-shares-presumption",
      "qa-uae-co-owner-sell-his-share",
      "qa-uae-co-owner-lease-share-without-consent",
      "qa-uae-co-owner-usufruct-share",
      "qa-uae-co-ownership-expenses-contribution",
      "qa-uae-building-common-parts-ownership",
      "qa-uae-common-parts-not-partitionable",
      "qa-uae-apartment-owner-common-areas-share",
      "qa-uae-common-area-share-transfer-with-unit",
      "qa-uae-developer-retain-common-roof",
      "qa-uae-waqf-or-common-area-partition-claim",
      "qa-uae-building-management-common-parts",
      "qa-uae-owners-association-maintenance-fees",
    ],
    guideSlugs: [],
    articleSlugs: [],
    infographicSlugs: [],
    relatedTopicSlugs: ["property-ownership-transfer-uae", "usufruct-vs-ownership-uae"],
  },
  {
    slug: "usufruct-vs-ownership-uae",
    titleAr: "حق الانتفاع مقابل الملكية العقارية في الإمارات",
    titleEn: "Usufruct vs. ownership of real estate in the UAE",
    h1Ar: "حق الانتفاع مقابل الملكية العقارية في الإمارات",
    descriptionAr:
      "ما الفرق بين حق الانتفاع وملكية العقار؟ مدة الحق وانتهاؤه، معيار العناية المطلوب من المنتفع، مصير البناء الذي يقيمه، وحق المالك عند إساءة الاستعمال.",
    descriptionEn:
      "Usufruct vs. property ownership in the UAE: duration, duty of care, ownership of buildings erected by the usufructuary, and owner's remedies.",
    keywords: [
      "حق الانتفاع العقار الإمارات",
      "الفرق بين الانتفاع والملكية",
      "انتهاء حق الانتفاع",
      "UAE usufruct right real estate",
      "usufruct vs ownership UAE",
    ],
    introAr:
      "يمنح حق الانتفاع صاحبه استغلال العقار وخراجاته مدة معينة دون أن يصبح مالكاً لرقبته، بخلاف الملكية التي تجمع الرقبة والانتفاع. ونظّم قانون المعاملات المدنية الاتحادي رقم 25 لسنة 2025 التزامات المنتفع ومصير ما يُقيمه من إنشاءات عند انتهاء الحق. تقارن الأسئلة أدناه بين الحقين في الحالات العملية.",
    keyPointsAr: [
      "المنتفع يستحق ثمار العقار وإيجاراته خلال مدة الانتفاع لا ملكية الرقبة.",
      "ينتهي الانتفاع بانقضاء مدته أو بوفاة المنتفع وفق أحكام القانون ونوع الحق.",
      "يُلزم المنتفع بمعيار العناية في استعمال العين وعدم الإخلال بحقوق المالك.",
      "لمالك الرقبة حق الاعتراض على إساءة الاستعمال وطلب التوقف أو التعويض وفق القانون.",
    ],
    questionSlugs: [
      "qa-uae-usufruct-right-definition-real-estate",
      "qa-uae-usufruct-duration-and-expiry",
      "qa-uae-usufructuary-duty-of-care",
      "qa-uae-owner-object-to-usufruct-misuse",
      "qa-uae-usufruct-land-builds-ownership",
      "qa-uae-property-fruits-and-income",
      "qa-uae-crops-fruits-owner-rights",
      "qa-uae-owner-powers-over-property",
    ],
    guideSlugs: [],
    articleSlugs: [],
    infographicSlugs: [],
    relatedTopicSlugs: ["musataha-uae", "co-ownership-common-parts-uae"],
  },
  {
    slug: "property-defects-warranty-uae",
    titleAr: "عيوب العقار وضمان المطالبة في الإمارات",
    titleEn: "Real estate defects & warranty claims in the UAE",
    h1Ar: "عيوب العقار وضمان المطالبة في الإمارات",
    descriptionAr:
      "مهلة المطالبة بالعيب الخفي في العقار، أثر إخفاء البائع للعيب، وحقوق المشتري في ضوء قانون المعاملات المدنية الاتحادي رقم 25 لسنة 2025.",
    descriptionEn:
      "Hidden defects in UAE real estate: one-year warranty period, seller fraud, and buyer remedies under Civil Transactions Law 25/2025.",
    keywords: [
      "عيب في عقار مشتري الإمارات",
      "مهلة الضمان عيب العقار سنة",
      "البائع أخفى عيباً عقار",
      "UAE property defect warranty one year",
      "hidden defect real estate UAE",
    ],
    introAr:
      "يُثار عند شراء العقار سؤال متكرر حول مهلة إثبات العيب الخفي والردّ على دفع البائع بانقضاء سنة الضمان. وتُفرّق أحكام قانون المعاملات المدنية الاتحادي رقم 25 لسنة 2025 بين العيب الذي يطّلع عليه المشتري عند التسليم والعيب الخفي، كما تربط أثر الإخفاء بحسن النية. راجع الإجابات الموثّقة أدناه.",
    keyPointsAr: [
      "تُحدَّد مهلة المطالبة بالعيب الخفي بسنة من التسليم وفق أحكام القانون، مع استثناءات مرتبطة بالإخفاء.",
      "إخفاء البائع للعيب عن قصد يُؤثّر في دفعه بانقضاء مهلة الضمان.",
      "تُوثَّق حالة العين وقت التسليم بالمعاينة والمراسلات لتسهيل إثبات العيب.",
      "النص الرسمي المنشور على بوابة التشريعات الاتحادية هو المرجع النهائي عند التقدير القضائي.",
    ],
    questionSlugs: [
      "qa-uae-property-defect-warranty-one-year",
      "qa-uae-hidden-defect-fraud-warranty",
      "qa-uae-land-airspace-subsoil-rights",
      "qa-uae-landowner-below-ground-construction",
      "qa-uae-foreign-owner-inheritance-real-estate",
    ],
    guideSlugs: ["consumer-defective-product"],
    articleSlugs: [],
    infographicSlugs: [],
    relatedTopicSlugs: ["property-ownership-transfer-uae", "consumer-protection-uae"],
  },
  {
    slug: "labor-rights-uae",
    titleAr: "حقوق العمل في الإمارات: الأجر والإجازات ومكافأة نهاية الخدمة",
    titleEn: "UAE labour rights: wages, leave & end-of-service gratuity",
    h1Ar: "حقوق العمل في الإمارات: الأجر والإجازات ومكافأة نهاية الخدمة",
    descriptionAr:
      "إجابات موثّقة وفق قانون تنظيم علاقات العمل الاتحادي رقم 33 لسنة 2021: تأخر الرواتب، الإجازة السنوية، فترة الاختبار، إجازة الوضع والمرض، مكافأة نهاية الخدمة، والفصل التعسفي.",
    descriptionEn:
      "UAE Labour Law 33/2021 Q&A: unpaid wages, annual leave, probation, gratuity, maternity/sick leave and unfair dismissal.",
    keywords: [
      "قانون العمل الإمارات 33 لسنة 2021",
      "مكافأة نهاية الخدمة الإمارات",
      "تأخر الراتب شكوى الإمارات",
      "الإجازة السنوية الإمارات",
      "UAE labour law 33/2021",
      "end of service gratuity UAE",
      "unpaid wages UAE complaint",
    ],
    introAr:
      "نظّم قانون تنظيم علاقات العمل الاتحادي رقم 33 لسنة 2021 أهم حقوق العامل والتزامات صاحب العمل، ومنها موعد صرف الأجر، الإجازة السنوية، أحكام فترة الاختبار، إجازة الوضع والمرض، ومكافأة نهاية الخدمة. تجمع هذه الصفحة أسئلة موثّقة بمراجع المواد الرسمية لتوضيح الحالات العملية مع التنبيه إلى اختلاف بعض الإجراءات بحسب طبيعة العمل.",
    keyPointsAr: [
      "للعامل حق في صرف الأجر في مواعيده النظامية، وتأخره يفتح مسار الشكوى لدى الجهة المختصة.",
      "تُحسب مكافأة نهاية الخدمة على أساس الأجر الأساسي ومدة الخدمة وفق قانون 33/2021.",
      "تُحدَّد الإجازة السنوية وفق مدة الخدمة، وتنظّم أحكام الاختبار والإجازات الأخرى في القانون.",
      "تُوثَّق المراسلات وكشوف الرواتب والعقد لتسهيل إثبات المطالبة.",
    ],
    questionSlugs: [
      "qa-uae-labor-unpaid-wages",
      "qa-uae-labor-annual-leave",
      "qa-uae-labor-probation",
      "qa-uae-labor-gratuity",
      "qa-uae-labor-maternity-sick",
      "qa-uae-labor-unfair-dismissal",
      "qa-uae-domestic-worker-wage-delay",
    ],
    guideSlugs: ["unpaid-wages-labor-complaint"],
    articleSlugs: ["uae-labor-essentials-33-2021"],
    infographicSlugs: ["uae-labor-rights-steps"],
    relatedTopicSlugs: ["returned-cheque-enforcement-uae", "consumer-protection-uae"],
  },
  {
    slug: "returned-cheque-enforcement-uae",
    titleAr: "الشيك المرتجع والتنفيذ الجبري في الإمارات",
    titleEn: "Returned cheque & enforcement in the UAE",
    h1Ar: "الشيك المرتجع والتنفيذ الجبري في الإمارات",
    descriptionAr:
      "رجوع الشيك لعدم كفاية الرصيد، طلب التنفيذ الجبري، تسوية الوساطة القضائية، وطلب تسوية الإعسار — إجابات عملية موثّقة بالتشريعات الإماراتية.",
    descriptionEn:
      "Bounced cheque, execution proceedings, mediation settlement enforcement and insolvency settlement in the UAE.",
    keywords: [
      "الشيك المرتجع الإمارات",
      "التنفيذ الجبري شيك",
      "تسوية الوساطة القضائية الإمارات",
      "طلب تسوية الإعسار",
      "bounced cheque UAE execution",
      "returned cheque UAE law",
    ],
    introAr:
      "يُعدّ الشيك أداة وفاء شائعة، ويثور عند ارتداده لعدم كفاية الرصيد سؤال حول المسار القانوني المتاح للدائن، وإمكانية اللجوء مباشرة إلى التنفيذ الجبري. كما تطرح تسويات الوساطة والإعسار أسئلة حول قابليتها للتنفيذ. توضّح الأسئلة الموثّقة أدناه الفروق بين المسارات.",
    keyPointsAr: [
      "تُحدَّد إجراءات المطالبة بالشيك المرتجع بحسب قانون المعاملات التجارية والأنظمة المعمول بها.",
      "تكتسب تسوية الوساطة القضائية قوة التنفيذ بعد استكمال الإجراءات النظامية المقررة.",
      "يُتيح نظام الإعسار مساراً قضائياً لتسوية الديون بشروط وإجراءات محددة.",
      "تُفيد صيانة أصل الشيك وإشعار الارتداد ومستندات الدين في إثبات المطالبة.",
    ],
    questionSlugs: [
      "qa-uae-bounced-cheque-execution",
      "qa-uae-mediation-settlement-enforcement",
      "qa-uae-insolvency-settlement-application",
      "qa-uae-certified-translation-court-filing",
      "qa-uae-civil-procedure-nullity-service",
    ],
    guideSlugs: ["returned-cheque-claim", "received-court-or-enforcement-notice"],
    articleSlugs: [],
    infographicSlugs: ["uae-returned-cheques", "uae-court-notice-steps"],
    relatedTopicSlugs: ["labor-rights-uae", "electronic-contracts-data-ip-uae"],
  },
  {
    slug: "consumer-protection-uae",
    titleAr: "حماية المستهلك في الإمارات: السلعة المعيبة والإعلان المضلل",
    titleEn: "Consumer protection in the UAE: defective goods & misleading ads",
    h1Ar: "حماية المستهلك في الإمارات: السلعة المعيبة والإعلان المضلل",
    descriptionAr:
      "حقوقك عند شراء سلعة معيبة أو مقلدة أو التعرض لإعلان مضلل وفق قانون حماية المستهلك الاتحادي رقم 15 لسنة 2020، مع خطوات المطالبة.",
    descriptionEn:
      "UAE Consumer Protection Law 15/2020: defective or counterfeit goods, misleading advertising and claim steps.",
    keywords: [
      "قانون حماية المستهلك الإمارات 15 لسنة 2020",
      "السلعة المعيبة الإمارات حقوق المستهلك",
      "الإعلان المضلل الإمارات",
      "بضاعة مقلدة استرداد الثمن",
      "UAE consumer protection law",
      "defective product UAE consumer rights",
    ],
    introAr:
      "يمنح قانون حماية المستهلك الاتحادي رقم 15 لسنة 2020 المستهلك حقوقاً مرتبطة بسلامة السلعة وصحة المعلومات والإعلانات، ويُنظّم مسارات الشكوى والاستبدال أو الاسترداد. توضّح الأسئلة الموثّقة أدناه كيفية التصرّف عند ظهور عيب، أو اكتشاف تقليد، أو التعرّض لإعلان مضلل.",
    keyPointsAr: [
      "للمستهلك حق المطالبة بإصلاح السلعة المعيبة أو استبدالها أو استرداد ثمنها وفق أحكام القانون.",
      "تُعد الإعلانات المضللة والتخفيضات الوهمية من الممارسات المنظّمة قانوناً.",
      "الاحتفاظ بالفاتورة والصور والمراسلات عنصر أساسي لإثبات المطالبة.",
      "تُقدَّم الشكوى لدى الجهة المختصة في الإمارة أو عبر قنوات حماية المستهلك المعتمدة.",
    ],
    questionSlugs: [
      "qa-uae-consumer-defective-goods",
      "qa-uae-consumer-misleading-ads",
      "qa-uae-counterfeit-goods-refund",
    ],
    guideSlugs: ["consumer-defective-product"],
    articleSlugs: ["uae-consumer-protection-15-2020"],
    infographicSlugs: ["uae-consumer-defect-steps"],
    relatedTopicSlugs: ["property-defects-warranty-uae", "labor-rights-uae"],
  },
  {
    slug: "family-law-civil-marriage-uae",
    titleAr: "الأحوال الشخصية والزواج المدني في الإمارات",
    titleEn: "Personal status & civil marriage in the UAE",
    h1Ar: "الأحوال الشخصية والزواج المدني في الإمارات",
    descriptionAr:
      "الفرق بين قانون الأحوال الشخصية الاتحادي والقانون المدني للأحوال الشخصية، الزواج المدني لغير المسلمين في أبوظبي، وأمر منع العنف الأسري.",
    descriptionEn:
      "UAE personal status framework, civil marriage for non-Muslims in Abu Dhabi, and domestic violence restraining orders.",
    keywords: [
      "الأحوال الشخصية الإمارات",
      "الزواج المدني أبوظبي غير المسلمين",
      "أمر منع العنف الأسري الإمارات",
      "UAE civil marriage Abu Dhabi",
      "UAE personal status law",
    ],
    introAr:
      "تتعدد الأطر التشريعية المنظّمة لمسائل الأحوال الشخصية في الإمارات بحسب الديانة والإمارة، إلى جانب قانون الأحوال الشخصية المدنية الاتحادي الذي يوفّر مساراً مدنياً لغير المسلمين. وتُعرّف الأسئلة أدناه الفروق الأساسية وإجراءات الزواج المدني وأوامر الحماية من العنف الأسري، مع التنويه بضرورة التحقق من النصوص الرسمية.",
    keyPointsAr: [
      "يُطبَّق القانون المدني للأحوال الشخصية على غير المسلمين وفق شروطه وإجراءاته.",
      "تختلف جهات التسجيل والإجراءات بين الإمارات، وعلى رأسها أبوظبي في مسار الزواج المدني.",
      "تُنظَّم أوامر منع العنف الأسري بإجراءات قضائية تهدف إلى حماية المتضرر.",
      "تُعد المراجعة مع مختص مرخّص خطوة مهمة قبل إتمام أي إجراء أُسري.",
    ],
    questionSlugs: [
      "qa-uae-family-civil-personal-status",
      "qa-uae-family-abudhabi-civil-marriage",
      "qa-uae-domestic-violence-restraining-order",
    ],
    guideSlugs: [],
    articleSlugs: ["uae-family-law-map"],
    infographicSlugs: [],
    relatedTopicSlugs: ["electronic-contracts-data-ip-uae"],
  },
  {
    slug: "electronic-contracts-data-ip-uae",
    titleAr: "العقود الإلكترونية، حماية البيانات، والملكية الفكرية في الإمارات",
    titleEn: "Electronic contracts, data protection & IP in the UAE",
    h1Ar: "العقود الإلكترونية، حماية البيانات، والملكية الفكرية في الإمارات",
    descriptionAr:
      "حجية المراسلات والبريد الإلكتروني وشرط التحكيم، حقوق البيانات الشخصية والإخطار عن التسريب، وحماية العلامة التجارية وحقوق النشر في الإمارات.",
    descriptionEn:
      "UAE e-contracts and email evidence, personal data rights and breach notification, trademarks and copyright.",
    keywords: [
      "العقود الإلكترونية الإمارات",
      "حجية البريد الإلكتروني كدليل",
      "حماية البيانات الشخصية الإمارات",
      "العلامة التجارية الإمارات",
      "UAE electronic transactions law",
      "UAE personal data protection",
      "UAE trademark registration renewal",
    ],
    introAr:
      "تُغطّي هذه الصفحة ثلاثة محاور متكررة في التعاملات الحديثة داخل الإمارات: حجية التعاقد والمراسلات الإلكترونية، التزامات حماية البيانات الشخصية عند التعامل مع الشركات أو عند وقوع تسريب، وأساس حماية العلامات التجارية والمصنّفات. ترتبط كل إجابة بمواد تشريعية رسمية منشورة على بوابة التشريعات الاتحادية.",
    keyPointsAr: [
      "تُعتد بالكتابة الإلكترونية والمراسلات كدليل وفق أحكام قانون المعاملات الإلكترونية الاتحادية، مع قواعد الإثبات القضائية.",
      "للأفراد حقوق على بياناتهم الشخصية، وعلى الجهات التزامات عند معالجتها أو عند تسريبها.",
      "تُحماية العلامات التجارية عبر التسجيل وتُجدَّد وفق المدد النظامية، وتُحفظ الحقوق الأدبية والمالية للمصنّفات.",
      "النصوص الرسمية المنشورة على بوابة التشريعات الاتحادية هي المرجع المعتمد.",
    ],
    questionSlugs: [
      "qa-uae-civil-contract-formation",
      "qa-uae-civil-evidence-electronic",
      "qa-uae-ecommerce-email-contract-proof",
      "qa-uae-arbitration-clause-by-email",
      "qa-uae-data-protection-basics",
      "qa-uae-data-breach-notification-duties",
      "qa-uae-trademark-protection-renewal",
      "qa-uae-copyright-social-media-repost",
      "qa-uae-medical-error-complaint-path",
      "qa-uae-leaked-medical-records-cybercrime",
      "qa-uae-notary-identity-capacity-verification",
      "qa-uae-drone-registration-before-operation",
      "qa-uae-corporate-tax-small-business-relief",
      "qa-uae-visa-overstay-daily-fine",
    ],
    guideSlugs: [],
    articleSlugs: [],
    infographicSlugs: [],
    relatedTopicSlugs: ["returned-cheque-enforcement-uae", "family-law-civil-marriage-uae"],
  },
];

export function getTopicBySlug(slug: string): SeoTopic | undefined {
  return SEO_TOPICS.find((t) => t.slug === slug);
}

/** Topics that include a given Q&A slug (used for breadcrumbs + cross-links). */
export function getTopicsForQuestion(slug: string): SeoTopic[] {
  return SEO_TOPICS.filter((t) => t.questionSlugs.includes(slug));
}

/** Related Q&A slugs for a guide / article / infographic via shared topics. */
export function relatedQuestionSlugsForContent(refs: {
  guideSlug?: string;
  articleSlug?: string;
  infographicSlug?: string;
}): string[] {
  const matches = SEO_TOPICS.filter(
    (t) =>
      (refs.guideSlug && t.guideSlugs.includes(refs.guideSlug)) ||
      (refs.articleSlug && t.articleSlugs.includes(refs.articleSlug)) ||
      (refs.infographicSlug && t.infographicSlugs.includes(refs.infographicSlug))
  );
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of matches) {
    for (const s of t.questionSlugs) {
      if (!seen.has(s)) {
        seen.add(s);
        out.push(s);
      }
    }
  }
  return out.slice(0, 6);
}
