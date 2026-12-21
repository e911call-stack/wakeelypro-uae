/**
 * Legal Aid Concierge — structured tool declarations.
 *
 * These schemas are the concierge's action surface: the deterministic engine
 * (nlu.ts) produces tool calls conforming to them, and the client executor
 * (src/components/concierge/concierge.tsx) runs the calls against the real
 * platform. They are declared bilingual + JSON-schema style on purpose:
 *
 * 1. They document the assistant's capabilities in ONE place (the "system
 *    card" a reviewer reads).
 * 2. A future LLM brain can pass them to a function-calling provider
 *    unchanged (mirroring src/lib/legal-corpus/tool-declarations.ts, the
 *    pattern already used for the Gemini analysis tools).
 *
 * NOTE: this file is intentionally free of `import "server-only"` so it can
 * be imported from tests and the client component alike.
 */

import { CITIES, CONTRACT_TEMPLATES, PRACTICE_AREAS } from "./catalog";
import type { ConciergeToolName, ToolDeclaration } from "./types";

const PRACTICE_AREA_ENUM = PRACTICE_AREAS.map((p) => p.id);
const TEMPLATE_ENUM = CONTRACT_TEMPLATES.map((t) => t.slug);
const CITY_ENUM = CITIES.map((c) => c.id);

export const CONCIERGE_TOOL_DECLARATIONS: Record<ConciergeToolName, ToolDeclaration> = {
  filter_legal_services: {
    name: "filter_legal_services",
    description: {
      ar: "تصفية فوري لفئات المساعدة القانونية على المنصة: الخدمات القانونية، النماذج والعقود القابلة للتنزيل، أو دليل المحامين المرخصين مع التصفية حسب التخصص والمدينة.",
      en: "Instantly filter legal aid categories on the platform: legal services, downloadable templates, or the directory of licensed lawyers filtered by practice area and city.",
    },
    parameters: {
      kind: {
        type: "string",
        enum: ["services", "templates", "lawyers", "qa"],
        description: {
          ar: "ما الذي تريد تصفيته: خدمات (services)، نماذج عقود (templates)، محامين (lawyers)، أو سؤال مجاني للمحامين (qa).",
          en: "What to filter: services, templates, lawyers, or a free question to lawyers (qa).",
        },
      },
      practiceArea: {
        type: "string",
        enum: PRACTICE_AREA_ENUM,
        description: {
          ar: "التخصص: عمل (labor)، إيجارات (rental)، أحوال شخصية (family)، جنائي (criminal)، تجاري (commercial)، مرور (traffic)، مستهلك (consumer).",
          en: "Practice area: labor, rental, family, criminal, commercial, traffic, consumer.",
        },
      },
      city: {
        type: "string",
        enum: CITY_ENUM,
        description: {
          ar: "المدينة لنتائج المحامين: دبي، الشارقة، العين، رأس الخيمة.",
          en: "City for lawyer results: Dubai, Abu Dhabi, Sharjah, Ajman, Fujairah, Ras Al Khaimah, Umm Al Quwain, Al Ain.",
        },
      },
    },
  },

  track_case: {
    name: "track_case",
    description: {
      ar: "التحقق من الحالة اللحظية لطلب مساعدة قانونية أو حجز استشارة باستخدام الرقم المرجعي (رقم الطلب، أو مرجع الدفع PAY).",
      en: "Check the real-time status of a submitted legal aid request or consultation booking using its reference number (matter ID or PAY- payment reference).",
    },
    parameters: {
      reference: {
        type: "string",
        description: {
          ar: "الرقم المرجعي كما ظهر لك عند تقديم الطلب أو في رسالة الدفع (مثال: cm3x… أو PAY-XXXXXXXXXX).",
          en: "The reference number shown when the request was submitted or on the payment message (e.g. cm3x… or PAY-XXXXXXXXXX).",
        },
      },
    },
  },

  open_document_wizard: {
    name: "open_document_wizard",
    description: {
      ar: "فتح استبيان صياغة مستند محدد أو مسار مراجعة وتحليل الوثائق تلقائياً بناءً على طلب المستخدم.",
      en: "Automatically open a specific document drafting questionnaire or the document review flow based on the user's request.",
    },
    parameters: {
      target: {
        type: "string",
        enum: [...TEMPLATE_ENUM, "document_analysis"],
        description: {
          ar: "القالب المطلوب (مثل rental-agreement، employment-contract) أو document_analysis لتحليل ومراجعة وثيقة.",
          en: "The requested template (e.g. rental-agreement, employment-contract) or document_analysis for reviewing a document.",
        },
      },
      mode: {
        type: "string",
        enum: ["draft", "review"],
        description: {
          ar: "draft لصياغة مستند جديد، review لمراجعة/تحليل وثيقة قائمة.",
          en: "draft to generate a new document, review to analyze an existing one.",
        },
      },
    },
  },

  contact_provider: {
    name: "contact_provider",
    description: {
      ar: "فتح دليل المحامين المرخصين المحايد أو صفحة الأسئلة العامة. لا ترشّح محامياً بعينه، والاختيار والتواصل مسؤولية المستخدم.",
      en: "Open the neutral directory of licensed lawyers or the public Q&A page. Never recommends a specific lawyer; the user chooses whom to contact.",
    },
    parameters: {
      channel: {
        type: "string",
        enum: ["booking", "message", "qa"],
        description: {
          ar: "قناة التواصل: حجز موعد (booking)، محادثة/رسالة (message)، أو سؤال مجاني (qa).",
          en: "Contact channel: booking, message, or qa (free question).",
        },
      },
      practiceArea: {
        type: "string",
        enum: PRACTICE_AREA_ENUM,
        description: {
          ar: "التخصص المطلوب إن ذكره المستخدم.",
          en: "The requested practice area, if the user mentioned one.",
        },
      },
    },
  },
};

export const CONCIERGE_TOOL_NAMES = Object.keys(CONCIERGE_TOOL_DECLARATIONS) as ConciergeToolName[];
