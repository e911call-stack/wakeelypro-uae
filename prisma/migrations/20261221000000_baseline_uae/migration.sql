-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "vector";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('CITIZEN', 'LAWYER', 'ADMIN');

-- CreateEnum
CREATE TYPE "Language" AS ENUM ('ar', 'en');

-- CreateEnum
CREATE TYPE "DocumentType" AS ENUM ('rental', 'employment', 'traffic', 'consumer', 'general');

-- CreateEnum
CREATE TYPE "LawyerScore" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- CreateEnum
CREATE TYPE "ReviewStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'FLAGGED');

-- CreateEnum
CREATE TYPE "DocStatus" AS ENUM ('PENDING', 'PROCESSED', 'REVIEWED', 'FAILED');

-- CreateEnum
CREATE TYPE "LeadStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'CONVERTED');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PAID', 'FAILED', 'REFUND_PENDING', 'REFUNDED');

-- CreateEnum
CREATE TYPE "ConsultationStatus" AS ENUM ('REQUESTED', 'PAID', 'ASSIGNED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "AppointmentStatus" AS ENUM ('PENDING_PAYMENT', 'PAID', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW');

-- CreateEnum
CREATE TYPE "RiskSeverity" AS ENUM ('low', 'medium', 'high');

-- CreateEnum
CREATE TYPE "LegalCorpusStatus" AS ENUM ('in_force', 'amended', 'repealed', 'superseded');

-- CreateEnum
CREATE TYPE "QuestionSourceType" AS ENUM ('ai_generated', 'user_submitted', 'lawyer_submitted', 'editorial', 'imported');

-- CreateEnum
CREATE TYPE "AnswerType" AS ENUM ('ai', 'lawyer', 'hybrid', 'editorial');

-- CreateEnum
CREATE TYPE "AnswerReviewStatus" AS ENUM ('not_reviewed', 'pending_review', 'reviewed', 'approved', 'rejected', 'needs_revision');

-- CreateEnum
CREATE TYPE "QualityLevel" AS ENUM ('LEVEL_0', 'LEVEL_1', 'LEVEL_2', 'LEVEL_3', 'LEVEL_4');

-- CreateEnum
CREATE TYPE "SourceStatus" AS ENUM ('draft', 'active', 'amended', 'superseded', 'archived');

-- CreateEnum
CREATE TYPE "GenerationJobStatus" AS ENUM ('pending', 'running', 'completed', 'failed', 'cancelled');

-- CreateEnum
CREATE TYPE "UncertaintyLevel" AS ENUM ('CLEAR_LEGAL_RULE', 'FACT_DEPENDENT', 'INSUFFICIENT_SOURCE_INFO', 'CONFLICTING_SOURCES', 'REQUIRES_PROFESSIONAL_REVIEW');

-- CreateEnum
CREATE TYPE "QuestionVisibility" AS ENUM ('public_q', 'private_q', 'ai_only');

-- CreateEnum
CREATE TYPE "QuestionStatus" AS ENUM ('draft', 'submitted', 'ai_processing', 'awaiting_user_info', 'open_for_answers', 'answered', 'lawyer_contacted', 'resolved', 'closed', 'moderated', 'rejected');

-- CreateEnum
CREATE TYPE "MatterStatus" AS ENUM ('new_matter', 'intake', 'awaiting_documents', 'lawyer_requested', 'lawyer_assigned', 'consultation_scheduled', 'active', 'resolved', 'closed');

-- CreateEnum
CREATE TYPE "IntakeStatus" AS ENUM ('in_progress', 'completed', 'abandoned');

-- CreateEnum
CREATE TYPE "ModerationStatus" AS ENUM ('ok', 'pending_review', 'flagged', 'removed');

-- CreateEnum
CREATE TYPE "NotificationKind" AS ENUM ('new_answer', 'answer_helpful', 'lawyer_responded', 'matched_lawyer', 'lawyer_accepted', 'new_message', 'document_uploaded', 'ai_analysis_completed', 'deadline_approaching', 'moderation_action', 'new_lead', 'new_question', 'contract_review_requested');

-- CreateEnum
CREATE TYPE "ConversationKind" AS ENUM ('lead', 'matter', 'direct');

-- CreateEnum
CREATE TYPE "ReportReason" AS ENUM ('spam', 'advertising', 'abuse', 'personal_data', 'fake_legal', 'impersonation', 'inappropriate', 'ai_misinformation', 'dangerous_instructions', 'other');

-- CreateEnum
CREATE TYPE "LawyerPayoutStatus" AS ENUM ('PENDING', 'CALCULATED', 'APPROVED', 'PAID', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ServiceCategory" AS ENUM ('poa', 'contract_review', 'lease_drafting', 'legal_consultation', 'other');

-- CreateEnum
CREATE TYPE "ServiceDeliveryMode" AS ENUM ('fully_remote', 'hybrid', 'in_person_required', 'case_by_case', 'unknown');

-- CreateEnum
CREATE TYPE "ServiceStatus" AS ENUM ('draft', 'active', 'deprecated', 'retired');

-- CreateEnum
CREATE TYPE "ProcedureStatus" AS ENUM ('draft', 'active', 'superseded', 'archived');

-- CreateEnum
CREATE TYPE "EligibilityKind" AS ENUM ('jurisdiction', 'age', 'residency', 'document_possession', 'prior_step_done', 'payment_received', 'custom_rule');

-- CreateEnum
CREATE TYPE "EligibilityCheckResult" AS ENUM ('eligible', 'ineligible', 'unknown');

-- CreateEnum
CREATE TYPE "MatterStepStatus" AS ENUM ('pending', 'in_progress', 'blocked', 'completed', 'skipped', 'failed');

-- CreateEnum
CREATE TYPE "ContractRiskLevel" AS ENUM ('low', 'medium', 'high');

-- CreateEnum
CREATE TYPE "GeneratedContractStatus" AS ENUM ('draft', 'under_review', 'approved', 'signed', 'expired', 'voided');

-- CreateEnum
CREATE TYPE "LegalAgreementKind" AS ENUM ('CONTRACT', 'ANNEX');

-- CreateEnum
CREATE TYPE "LegalAgreementStatus" AS ENUM ('DRAFT', 'SENT', 'VIEWED', 'PARTIALLY_SIGNED', 'SIGNED', 'EXPIRED', 'REVOKED', 'DECLINED');

-- CreateEnum
CREATE TYPE "LegalAgreementSignerStatus" AS ENUM ('PENDING', 'SIGNED', 'DECLINED');

-- CreateEnum
CREATE TYPE "LegalAgreementEventType" AS ENUM ('CREATED', 'UPDATED', 'SENT', 'RESENT', 'VIEWED', 'OTP_REQUESTED', 'OTP_VERIFIED', 'SIGNED', 'DECLINED', 'EXPIRED', 'REVOKED', 'SIGNED_PDF_GENERATED', 'ANNEX_CREATED', 'EMAIL_FAILED');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "name" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'CITIZEN',
    "language" "Language" NOT NULL DEFAULT 'ar',
    "isVerified" BOOLEAN NOT NULL DEFAULT false,
    "sessionVersion" INTEGER NOT NULL DEFAULT 0,
    "revokedAt" TIMESTAMP(3),
    "staffRole" TEXT,
    "twoFactorSecret" TEXT,
    "twoFactorEnabled" BOOLEAN NOT NULL DEFAULT false,
    "twoFactorBackupCodes" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StaffPermission" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "permission" TEXT NOT NULL,
    "granted" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StaffPermission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeatureFlag" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "enabledProd" BOOLEAN,
    "errorMessageAr" TEXT,
    "errorMessageEn" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeatureFlag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformSetting" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'string',
    "label" TEXT NOT NULL,
    "description" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LawyerProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "barNumber" TEXT NOT NULL,
    "bio" JSONB NOT NULL,
    "specialties" TEXT[],
    "cities" TEXT[],
    "hourlyRate" INTEGER NOT NULL,
    "yearsExperience" INTEGER NOT NULL DEFAULT 0,
    "successStories" INTEGER NOT NULL DEFAULT 0,
    "languages" "Language"[] DEFAULT ARRAY['ar']::"Language"[],
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "rating" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalReviews" INTEGER NOT NULL DEFAULT 0,
    "avatarUrl" TEXT,
    "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    "subscriptionTier" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LawyerProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Document" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "fileUrl" TEXT NOT NULL,
    "fileType" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL DEFAULT 0,
    "title" TEXT NOT NULL,
    "documentType" "DocumentType" NOT NULL,
    "status" "DocStatus" NOT NULL DEFAULT 'PENDING',
    "contentExcerpt" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Analysis" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "documentType" "DocumentType" NOT NULL,
    "documentTitle" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "rights" TEXT[],
    "obligations" TEXT[],
    "risks" JSONB NOT NULL,
    "lawyerScore" "LawyerScore" NOT NULL,
    "lawyerReason" TEXT NOT NULL,
    "nextSteps" JSONB NOT NULL,
    "sources" JSONB NOT NULL,
    "sourceIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "confidenceScore" DOUBLE PRECISION NOT NULL DEFAULT 0.85,
    "rawResponse" JSONB,
    "plan" TEXT NOT NULL DEFAULT 'free',
    "reviewStatus" "ReviewStatus" NOT NULL DEFAULT 'APPROVED',
    "reviewedById" TEXT,
    "reviewNotes" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Analysis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Lead" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "lawyerId" TEXT NOT NULL,
    "analysisId" TEXT,
    "documentType" "DocumentType" NOT NULL,
    "message" TEXT NOT NULL,
    "feeOffered" INTEGER,
    "status" "LeadStatus" NOT NULL DEFAULT 'PENDING',
    "respondedAt" TIMESTAMP(3),
    "convertedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Lead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Review" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "lawyerId" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Review_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'AED',
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "kind" TEXT NOT NULL,
    "paymentRef" TEXT,
    "provider" TEXT,
    "externalId" TEXT,
    "invoiceUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OtpChallenge" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "consumedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "ip" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OtpChallenge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Consultation" (
    "id" TEXT NOT NULL,
    "analysisId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "lawyerId" TEXT,
    "status" "ConsultationStatus" NOT NULL DEFAULT 'REQUESTED',
    "question" TEXT,
    "attorneyNotes" TEXT,
    "roundNumber" INTEGER NOT NULL DEFAULT 1,
    "paymentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Consultation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LawyerAvailability" (
    "id" TEXT NOT NULL,
    "lawyerProfileId" TEXT NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "startMinutes" INTEGER NOT NULL,
    "endMinutes" INTEGER NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Dubai',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LawyerAvailability_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LawyerBlockedDate" (
    "id" TEXT NOT NULL,
    "lawyerProfileId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LawyerBlockedDate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Appointment" (
    "id" TEXT NOT NULL,
    "clientUserId" TEXT NOT NULL,
    "lawyerProfileId" TEXT NOT NULL,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "status" "AppointmentStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
    "matterType" TEXT,
    "city" TEXT,
    "urgency" TEXT,
    "budget" INTEGER,
    "description" TEXT,
    "paymentRef" TEXT,
    "paymentId" TEXT,
    "analysisId" TEXT,
    "attorneyNotes" TEXT,
    "completedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Appointment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LawyerPayout" (
    "id" TEXT NOT NULL,
    "lawyerProfileId" TEXT NOT NULL,
    "status" "LawyerPayoutStatus" NOT NULL DEFAULT 'PENDING',
    "amountFils" INTEGER NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'AED',
    "periodStart" TIMESTAMP(3),
    "periodEnd" TIMESTAMP(3),
    "itemCount" INTEGER NOT NULL DEFAULT 0,
    "calculatedById" TEXT,
    "approvedById" TEXT,
    "transferRef" TEXT,
    "note" TEXT,
    "calculatedAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LawyerPayout_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LawyerPayoutItem" (
    "id" TEXT NOT NULL,
    "payoutId" TEXT NOT NULL,
    "appointmentId" TEXT,
    "consultationId" TEXT,
    "amountFils" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LawyerPayoutItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "metadata" JSONB,
    "before" JSONB,
    "after" JSONB,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "reasonCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LegalCorpus" (
    "id" TEXT NOT NULL,
    "lawName" TEXT NOT NULL,
    "lawNameEn" TEXT,
    "lawNumber" TEXT,
    "jurisdictionCode" TEXT NOT NULL DEFAULT 'AE',
    "lawType" TEXT NOT NULL,
    "articleNumber" TEXT,
    "title" TEXT,
    "content" TEXT NOT NULL,
    "metadata" JSONB,
    "status" "LegalCorpusStatus" NOT NULL DEFAULT 'in_force',
    "effectiveFrom" TIMESTAMP(3),
    "effectiveTo" TIMESTAMP(3),
    "amendedBy" TEXT,
    "supersededBy" TEXT,
    "sourceUrl" TEXT,
    "lastCheckedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "embedding" vector(768),

    CONSTRAINT "LegalCorpus_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PracticeArea" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "descriptionAr" TEXT,
    "descriptionEn" TEXT,
    "parentId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PracticeArea_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Jurisdiction" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "region" TEXT,
    "city" TEXT,
    "parentId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Jurisdiction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LawyerPracticeArea" (
    "id" TEXT NOT NULL,
    "lawyerProfileId" TEXT NOT NULL,
    "practiceAreaId" TEXT NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LawyerPracticeArea_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LegalQuestion" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "originalQuestion" TEXT NOT NULL,
    "normalizedQuestion" TEXT,
    "language" "Language" NOT NULL DEFAULT 'ar',
    "visibility" "QuestionVisibility" NOT NULL DEFAULT 'public_q',
    "anonymousName" TEXT,
    "status" "QuestionStatus" NOT NULL DEFAULT 'submitted',
    "sourceType" "QuestionSourceType" NOT NULL DEFAULT 'user_submitted',
    "topicId" TEXT,
    "legalIssueId" TEXT,
    "canonicalQuestionId" TEXT,
    "isCanonical" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" TEXT,
    "publishedAt" TIMESTAMP(3),
    "practiceAreaId" TEXT,
    "jurisdictionId" TEXT,
    "legalIssue" TEXT,
    "country" TEXT,
    "region" TEXT,
    "city" TEXT,
    "urgency" TEXT,
    "incidentDate" TIMESTAMP(3),
    "deadlineDate" TIMESTAMP(3),
    "aiSummary" TEXT,
    "aiClassification" JSONB,
    "aiExplanation" TEXT,
    "aiDisclaimer" TEXT,
    "retrievedSourceIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "aiAuditLogId" TEXT,
    "userId" TEXT NOT NULL,
    "moderationStatus" "ModerationStatus" NOT NULL DEFAULT 'ok',
    "piiRedactedAt" TIMESTAMP(3),
    "viewCount" INTEGER NOT NULL DEFAULT 0,
    "answerCount" INTEGER NOT NULL DEFAULT 0,
    "helpfulCount" INTEGER NOT NULL DEFAULT 0,
    "seoTitle" TEXT,
    "seoDescription" TEXT,
    "canonicalUrl" TEXT,
    "matterId" TEXT,
    "intakeId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "clusterId" TEXT,

    CONSTRAINT "LegalQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LegalAnswer" (
    "id" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "lawyerId" TEXT,
    "userId" TEXT,
    "body" TEXT NOT NULL,
    "disclaimer" TEXT,
    "language" "Language" NOT NULL DEFAULT 'ar',
    "jurisdictionId" TEXT,
    "moderationStatus" "ModerationStatus" NOT NULL DEFAULT 'ok',
    "helpfulVotes" INTEGER NOT NULL DEFAULT 0,
    "reportCount" INTEGER NOT NULL DEFAULT 0,
    "isAccepted" BOOLEAN NOT NULL DEFAULT false,
    "answerType" "AnswerType" NOT NULL DEFAULT 'lawyer',
    "aiProvider" TEXT,
    "aiModel" TEXT,
    "promptVersion" TEXT,
    "confidence" DOUBLE PRECISION DEFAULT 0,
    "reviewStatus" "AnswerReviewStatus" NOT NULL DEFAULT 'not_reviewed',
    "qualityLevel" "QualityLevel" NOT NULL DEFAULT 'LEVEL_0',
    "uncertaintyLevel" "UncertaintyLevel",
    "reviewerId" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "knowledgeReviewerId" TEXT,
    "lawyerCommentary" TEXT,
    "publishedAt" TIMESTAMP(3),
    "versionNumber" INTEGER NOT NULL DEFAULT 1,
    "changeReason" TEXT,
    "supersedesAnswerId" TEXT,
    "structuredAnswer" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LegalAnswer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestionVote" (
    "id" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "value" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuestionVote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LegalIntake" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "IntakeStatus" NOT NULL DEFAULT 'in_progress',
    "language" "Language" NOT NULL DEFAULT 'ar',
    "rawText" TEXT NOT NULL,
    "structured" JSONB,
    "pendingQuestion" TEXT,
    "pendingQuestionId" TEXT,
    "finalSummary" TEXT,
    "recommendedPracticeAreaId" TEXT,
    "recommendedJurisdictionId" TEXT,
    "recommendedLawyers" JSONB,
    "recommendedServices" JSONB,
    "retrievedSourceIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "matterId" TEXT,
    "promptVersion" TEXT NOT NULL DEFAULT 'legal_intake_v1',
    "model" TEXT,
    "safetyFlags" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "LegalIntake_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LegalIntakeMessage" (
    "id" TEXT NOT NULL,
    "intakeId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT,

    CONSTRAINT "LegalIntakeMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LegalIntakeRecommendedLawyer" (
    "id" TEXT NOT NULL,
    "intakeId" TEXT NOT NULL,
    "lawyerProfileId" TEXT NOT NULL,
    "matchScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "matchReasons" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LegalIntakeRecommendedLawyer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LegalMatter" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "lawyerId" TEXT,
    "serviceId" TEXT,
    "status" "MatterStatus" NOT NULL DEFAULT 'new_matter',
    "facts" TEXT,
    "aiAnalysis" TEXT,
    "notes" TEXT,
    "deadline" TIMESTAMP(3),
    "analysisId" TEXT,
    "practiceAreaId" TEXT,
    "jurisdictionId" TEXT,
    "country" TEXT,
    "region" TEXT,
    "city" TEXT,
    "urgency" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "closedAt" TIMESTAMP(3),

    CONSTRAINT "LegalMatter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MatterDocument" (
    "id" TEXT NOT NULL,
    "matterId" TEXT NOT NULL,
    "documentId" TEXT,
    "uploadedById" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "fileUrl" TEXT NOT NULL,
    "fileType" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL DEFAULT 0,
    "description" TEXT,
    "aiAnalysis" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MatterDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentAnalysis" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "documentId" TEXT,
    "matterDocumentId" TEXT,
    "fileName" TEXT NOT NULL,
    "extractedText" TEXT,
    "parties" TEXT[],
    "dates" JSONB,
    "amounts" JSONB,
    "deadlines" JSONB,
    "obligations" TEXT[],
    "notices" TEXT[],
    "clauses" JSONB,
    "issues" TEXT[],
    "aiSummary" TEXT,
    "rawResponse" JSONB,
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "promptVersion" TEXT NOT NULL DEFAULT 'legal_doc_analysis_v1',
    "model" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DocumentAnalysis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "NotificationKind" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT,
    "link" TEXT,
    "metadata" JSONB,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Conversation" (
    "id" TEXT NOT NULL,
    "kind" "ConversationKind" NOT NULL DEFAULT 'direct',
    "clientUserId" TEXT NOT NULL,
    "lawyerId" TEXT,
    "matterId" TEXT,
    "leadId" TEXT,
    "questionId" TEXT,
    "lastMessageAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Conversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Message" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "attachments" JSONB,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LawyerReputation" (
    "id" TEXT NOT NULL,
    "lawyerId" TEXT NOT NULL,
    "totalAnswers" INTEGER NOT NULL DEFAULT 0,
    "acceptedAnswers" INTEGER NOT NULL DEFAULT 0,
    "totalHelpfulVotes" INTEGER NOT NULL DEFAULT 0,
    "totalReports" INTEGER NOT NULL DEFAULT 0,
    "avgResponseHours" DOUBLE PRECISION,
    "responseRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "profileCompleteness" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "verifiedCredentials" BOOLEAN NOT NULL DEFAULT false,
    "successfulConsultations" INTEGER NOT NULL DEFAULT 0,
    "clientReviewsAvg" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "clientReviewsCount" INTEGER NOT NULL DEFAULT 0,
    "score" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "scoreBreakdown" JSONB,
    "lastRecalculatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LawyerReputation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContentReport" (
    "id" TEXT NOT NULL,
    "reporterId" TEXT NOT NULL,
    "reason" "ReportReason" NOT NULL,
    "details" TEXT,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContentReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LegalSource" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "shortTitle" TEXT,
    "titleEn" TEXT,
    "jurisdictionId" TEXT,
    "sourceType" TEXT NOT NULL,
    "authority" TEXT,
    "issuingAuthority" TEXT,
    "officialUrl" TEXT,
    "publicationDate" TIMESTAMP(3),
    "effectiveDate" TIMESTAMP(3),
    "expiryDate" TIMESTAMP(3),
    "language" "Language" NOT NULL DEFAULT 'ar',
    "sourceUrl" TEXT,
    "version" TEXT,
    "status" "SourceStatus" NOT NULL DEFAULT 'active',
    "citationId" TEXT,
    "practiceAreaId" TEXT,
    "corpusId" TEXT,
    "fullText" TEXT,
    "documentHash" TEXT,
    "country" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LegalSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LegalSourceSection" (
    "id" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "sectionNumber" TEXT,
    "articleNumber" TEXT,
    "heading" TEXT,
    "text" TEXT NOT NULL,
    "language" "Language" NOT NULL DEFAULT 'ar',
    "effectiveDate" TIMESTAMP(3),
    "expiryDate" TIMESTAMP(3),
    "status" "SourceStatus" NOT NULL DEFAULT 'active',
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LegalSourceSection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIAnalysisLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "matterId" TEXT,
    "intakeId" TEXT,
    "questionId" TEXT,
    "promptVersion" TEXT NOT NULL,
    "model" TEXT,
    "inputSummary" TEXT,
    "retrievedSources" JSONB,
    "sourceIds" TEXT[],
    "response" TEXT,
    "confidence" DOUBLE PRECISION,
    "safetyFlags" TEXT[],
    "latencyMs" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AIAnalysisLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnswerCitation" (
    "id" TEXT NOT NULL,
    "answerId" TEXT NOT NULL,
    "sourceId" TEXT,
    "sectionId" TEXT,
    "excerpt" TEXT,
    "proposition" TEXT NOT NULL,
    "jurisdictionId" TEXT,
    "sourceVersion" TEXT,
    "effectiveDate" TIMESTAMP(3),
    "isValidated" BOOLEAN NOT NULL DEFAULT false,
    "validationNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnswerCitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LegalTopic" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "descriptionAr" TEXT,
    "descriptionEn" TEXT,
    "practiceAreaId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LegalTopic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LegalIssue" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "descriptionAr" TEXT,
    "descriptionEn" TEXT,
    "topicId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LegalIssue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestionCluster" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameEn" TEXT,
    "canonicalQuestionId" TEXT,
    "practiceAreaId" TEXT,
    "jurisdictionId" TEXT,
    "questionCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QuestionCluster_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnswerVersion" (
    "id" TEXT NOT NULL,
    "answerId" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "body" TEXT NOT NULL,
    "structuredAnswer" JSONB,
    "qualityLevel" "QualityLevel",
    "changedBy" TEXT,
    "changeReason" TEXT,
    "supersededAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnswerVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KnowledgeGap" (
    "id" TEXT NOT NULL,
    "searchQuery" TEXT NOT NULL,
    "normalizedQuery" TEXT,
    "jurisdictionId" TEXT,
    "practiceAreaId" TEXT,
    "searchCount" INTEGER NOT NULL DEFAULT 1,
    "lastSearchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL DEFAULT 'open',
    "draftQuestionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KnowledgeGap_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QAFeedback" (
    "id" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "userId" TEXT,
    "helpful" BOOLEAN NOT NULL,
    "missingInfo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QAFeedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QAGenerationJob" (
    "id" TEXT NOT NULL,
    "sourceId" TEXT,
    "sectionId" TEXT,
    "topic" TEXT,
    "proposedQuestion" TEXT,
    "generatedAnswer" TEXT,
    "status" "GenerationJobStatus" NOT NULL DEFAULT 'pending',
    "aiProvider" TEXT,
    "aiModel" TEXT,
    "promptVersion" TEXT,
    "qualityLevel" "QualityLevel",
    "reviewStatus" "AnswerReviewStatus",
    "error" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "reviewedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QAGenerationJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SourceChangeImpact" (
    "id" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "sectionId" TEXT,
    "changeType" TEXT NOT NULL,
    "changeDescription" TEXT,
    "affectedQuestionIds" TEXT[],
    "status" TEXT NOT NULL DEFAULT 'pending_review',
    "resolvedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SourceChangeImpact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Service" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "descriptionAr" TEXT,
    "descriptionEn" TEXT,
    "category" "ServiceCategory" NOT NULL,
    "practiceAreaId" TEXT,
    "jurisdictionId" TEXT,
    "deliveryMode" "ServiceDeliveryMode" NOT NULL DEFAULT 'unknown',
    "priceAed" INTEGER NOT NULL DEFAULT 0,
    "estimatedHours" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Service_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ServiceRequirement" (
    "id" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "documentNameAr" TEXT NOT NULL,
    "documentNameEn" TEXT NOT NULL,
    "descriptionAr" TEXT,
    "descriptionEn" TEXT,
    "isRequired" BOOLEAN NOT NULL DEFAULT true,
    "acceptFormats" TEXT[] DEFAULT ARRAY['pdf', 'jpg', 'png']::TEXT[],
    "maxFileSizeMb" INTEGER NOT NULL DEFAULT 10,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ServiceRequirement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LegalProcedure" (
    "id" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "previousVersionId" TEXT,
    "nameAr" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "descriptionAr" TEXT,
    "descriptionEn" TEXT,
    "status" "ProcedureStatus" NOT NULL DEFAULT 'draft',
    "effectiveFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effectiveTo" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LegalProcedure_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProcedureStep" (
    "id" TEXT NOT NULL,
    "procedureId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "nameAr" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "descriptionAr" TEXT,
    "descriptionEn" TEXT,
    "requiresDocumentUpload" BOOLEAN NOT NULL DEFAULT false,
    "requiresSignature" BOOLEAN NOT NULL DEFAULT false,
    "requiresNotary" BOOLEAN NOT NULL DEFAULT false,
    "requiresExternalSystem" BOOLEAN NOT NULL DEFAULT false,
    "externalSystem" TEXT,
    "estimatedHours" INTEGER,

    CONSTRAINT "ProcedureStep_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ServiceSourceCitation" (
    "id" TEXT NOT NULL,
    "serviceId" TEXT,
    "procedureStepId" TEXT,
    "legalSourceId" TEXT,
    "corpusId" TEXT,
    "articleLabel" TEXT,
    "contextAr" TEXT,
    "contextEn" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ServiceSourceCitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ServiceEligibilityRule" (
    "id" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "kind" "EligibilityKind" NOT NULL,
    "ruleKey" TEXT NOT NULL,
    "ruleValue" TEXT NOT NULL,
    "descriptionAr" TEXT,
    "descriptionEn" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ServiceEligibilityRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EligibilityCheck" (
    "id" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "matterId" TEXT,
    "eligible" "EligibilityCheckResult" NOT NULL DEFAULT 'unknown',
    "checkedRules" JSONB NOT NULL,
    "missingRequirements" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "evaluatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EligibilityCheck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MatterWorkflow" (
    "id" TEXT NOT NULL,
    "matterId" TEXT NOT NULL,
    "procedureId" TEXT,
    "currentStepId" TEXT,
    "status" "MatterStepStatus" NOT NULL DEFAULT 'pending',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MatterWorkflow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MatterStep" (
    "id" TEXT NOT NULL,
    "workflowId" TEXT NOT NULL,
    "procedureStepId" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "nameAr" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "status" "MatterStepStatus" NOT NULL DEFAULT 'pending',
    "assignedToUserId" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "blockedReason" TEXT,
    "notesAr" TEXT,
    "notesEn" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MatterStep_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MatterTask" (
    "id" TEXT NOT NULL,
    "stepId" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "doneAt" TIMESTAMP(3),
    "doneById" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MatterTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContractTemplate" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "descriptionAr" TEXT NOT NULL,
    "descriptionEn" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "riskLevel" "ContractRiskLevel" NOT NULL DEFAULT 'medium',
    "icon" TEXT NOT NULL DEFAULT 'FileText',
    "version" TEXT NOT NULL DEFAULT '1.0',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "legalBasisAr" TEXT,
    "legalBasisEn" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContractTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContractField" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "labelAr" TEXT NOT NULL,
    "labelEn" TEXT NOT NULL,
    "helpTextAr" TEXT,
    "helpTextEn" TEXT,
    "fieldType" TEXT NOT NULL,
    "options" JSONB,
    "isRequired" BOOLEAN NOT NULL DEFAULT true,
    "defaultValue" TEXT,
    "validationRule" TEXT,
    "validationMsgAr" TEXT,
    "validationMsgEn" TEXT,
    "stepNumber" INTEGER NOT NULL DEFAULT 1,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "dependsOn" TEXT,
    "dependsOnValue" TEXT,
    "conditionalClause" JSONB,

    CONSTRAINT "ContractField_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GeneratedContract" (
    "id" TEXT NOT NULL,
    "contractNumber" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "userId" TEXT,
    "status" "GeneratedContractStatus" NOT NULL DEFAULT 'draft',
    "answersJson" JSONB NOT NULL,
    "generatedHtml" TEXT NOT NULL,
    "riskLevel" "ContractRiskLevel" NOT NULL DEFAULT 'medium',
    "riskFactors" JSONB,
    "lawyerReviewRecommended" BOOLEAN NOT NULL DEFAULT false,
    "reviewedByUserId" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewNotes" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "parentContractId" TEXT,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GeneratedContract_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Workspace" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameEn" TEXT,
    "logoUrl" TEXT,
    "headerText" TEXT,
    "footerText" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Workspace_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkspaceMember" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'LAWYER',
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkspaceMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ValetCase" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "internalNumber" TEXT NOT NULL,
    "courtCaseNumber" TEXT,
    "caseType" TEXT NOT NULL DEFAULT 'أخرى',
    "courtName" TEXT,
    "courtLevel" TEXT,
    "emirate" TEXT,
    "judgeName" TEXT,
    "clientName" TEXT NOT NULL,
    "clientRole" TEXT,
    "clientIdNumber" TEXT,
    "clientContact" TEXT,
    "opponents" TEXT,
    "responsibleLawyer" TEXT,
    "poaNumber" TEXT,
    "poaDate" TIMESTAMP(3),
    "subject" TEXT,
    "claimAmount" DOUBLE PRECISION,
    "claimCurrency" TEXT NOT NULL DEFAULT 'AED',
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nextHearingDate" TIMESTAMP(3),
    "legalDeadline" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'جديدة',
    "riskLevel" TEXT NOT NULL DEFAULT 'منخفضة',
    "notes" TEXT,
    "tags" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ValetCase_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CaseParty" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "type" TEXT,
    "idNumber" TEXT,
    "contact" TEXT,
    "notes" TEXT,

    CONSTRAINT "CaseParty_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ValetLegalTemplate" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT,
    "name" TEXT NOT NULL,
    "nameEn" TEXT,
    "description" TEXT,
    "category" TEXT NOT NULL,
    "subCategory" TEXT,
    "riskLevel" TEXT NOT NULL DEFAULT 'منخفضة',
    "status" TEXT NOT NULL DEFAULT 'منشور',
    "source" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "headerTemplate" TEXT,
    "bodyTemplate" TEXT NOT NULL,
    "footerTemplate" TEXT,
    "disclaimer" TEXT,
    "reviewNotes" TEXT,
    "usageCount" INTEGER NOT NULL DEFAULT 0,
    "lastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ValetLegalTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TemplateField" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "labelEn" TEXT,
    "fieldType" TEXT NOT NULL,
    "placeholder" TEXT,
    "defaultValue" TEXT,
    "options" TEXT,
    "validation" TEXT,
    "conditionalOn" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isRequired" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "TemplateField_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ValetDocument" (
    "id" TEXT NOT NULL,
    "caseId" TEXT,
    "templateId" TEXT,
    "workspaceId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "docType" TEXT,
    "status" TEXT NOT NULL DEFAULT 'مسودة',
    "content" TEXT,
    "riskLevel" TEXT,
    "confidentiality" TEXT NOT NULL DEFAULT 'عادي',
    "keywords" TEXT,
    "currentVersion" INTEGER NOT NULL DEFAULT 1,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "exportedAt" TIMESTAMP(3),
    "exportedFormat" TEXT,
    "filedAt" TIMESTAMP(3),
    "draftDisclaimer" TEXT NOT NULL DEFAULT 'مسودة للمراجعة القانونية – لا تصلح للتقديم قبل اعتماد المحامي',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ValetDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentVersion" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "content" TEXT NOT NULL,
    "changeNote" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "templateId" TEXT,

    CONSTRAINT "DocumentVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentComment" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "authorId" TEXT,
    "authorName" TEXT,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DocumentComment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentApproval" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "reviewerId" TEXT,
    "reviewerName" TEXT,
    "comment" TEXT,
    "version" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DocumentApproval_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ValetAttachment" (
    "id" TEXT NOT NULL,
    "caseId" TEXT,
    "fileName" TEXT NOT NULL,
    "fileSize" INTEGER,
    "fileType" TEXT,
    "fileUrl" TEXT,
    "uploadedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ValetAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Hearing" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "time" TEXT,
    "location" TEXT,
    "judgeName" TEXT,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'مجدولة',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Hearing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Deadline" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "isLegal" BOOLEAN NOT NULL DEFAULT false,
    "isUrgent" BOOLEAN NOT NULL DEFAULT false,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Deadline_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ValetTask" (
    "id" TEXT NOT NULL,
    "caseId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "assignedTo" TEXT,
    "dueDate" TIMESTAMP(3),
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "priority" TEXT NOT NULL DEFAULT 'متوسطة',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ValetTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ValetAuditLog" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT,
    "caseId" TEXT,
    "documentId" TEXT,
    "userId" TEXT,
    "userName" TEXT,
    "action" TEXT NOT NULL,
    "entity" TEXT,
    "entityId" TEXT,
    "details" TEXT,
    "ipAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ValetAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExportJob" (
    "id" TEXT NOT NULL,
    "documentId" TEXT,
    "caseId" TEXT,
    "workspaceId" TEXT,
    "format" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'قيد الانتظار',
    "options" TEXT,
    "fileUrl" TEXT,
    "fileSize" INTEGER,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "ExportJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ValetBillingRecord" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "plan" TEXT NOT NULL DEFAULT 'أساسي',
    "amount" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'AED',
    "billingCycle" TEXT NOT NULL DEFAULT 'شهري',
    "status" TEXT NOT NULL DEFAULT 'نشط',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ValetBillingRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ValetNotification" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'معلومة',
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ValetNotification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LegalAgreementTemplate" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "titleAr" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "categoryAr" TEXT,
    "body" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LegalAgreementTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LegalAgreementDispatch" (
    "id" TEXT NOT NULL,
    "refNo" TEXT NOT NULL,
    "kind" "LegalAgreementKind" NOT NULL DEFAULT 'CONTRACT',
    "parentId" TEXT,
    "titleAr" TEXT NOT NULL,
    "templateSlug" TEXT NOT NULL,
    "templateVersion" INTEGER NOT NULL DEFAULT 1,
    "fields" JSONB NOT NULL,
    "body" JSONB NOT NULL,
    "status" "LegalAgreementStatus" NOT NULL DEFAULT 'DRAFT',
    "contentHash" TEXT,
    "unsignedPdfPath" TEXT,
    "unsignedPdfHash" TEXT,
    "signedPdfPath" TEXT,
    "signedPdfHash" TEXT,
    "sentAt" TIMESTAMP(3),
    "viewedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LegalAgreementDispatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LegalAgreementSigner" (
    "id" TEXT NOT NULL,
    "dispatchId" TEXT NOT NULL,
    "partyKey" TEXT NOT NULL,
    "labelAr" TEXT NOT NULL,
    "signerName" TEXT NOT NULL,
    "signerEmail" TEXT NOT NULL,
    "tokenHash" TEXT,
    "tokenExpiresAt" TIMESTAMP(3),
    "status" "LegalAgreementSignerStatus" NOT NULL DEFAULT 'PENDING',
    "viewedAt" TIMESTAMP(3),
    "otpVerifiedAt" TIMESTAMP(3),
    "otpVerifiedIp" TEXT,
    "signedAt" TIMESTAMP(3),
    "typedName" TEXT,
    "signaturePath" TEXT,
    "signatureHash" TEXT,
    "signedIp" TEXT,
    "signedUserAgent" TEXT,
    "declinedAt" TIMESTAMP(3),
    "declineReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LegalAgreementSigner_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LegalAgreementEvent" (
    "id" TEXT NOT NULL,
    "dispatchId" TEXT NOT NULL,
    "signerId" TEXT,
    "actorId" TEXT,
    "actorType" TEXT NOT NULL DEFAULT 'SYSTEM',
    "type" "LegalAgreementEventType" NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LegalAgreementEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_phone_idx" ON "User"("phone");

-- CreateIndex
CREATE INDEX "User_role_idx" ON "User"("role");

-- CreateIndex
CREATE INDEX "User_staffRole_idx" ON "User"("staffRole");

-- CreateIndex
CREATE INDEX "StaffPermission_userId_idx" ON "StaffPermission"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "StaffPermission_userId_permission_key" ON "StaffPermission"("userId", "permission");

-- CreateIndex
CREATE UNIQUE INDEX "FeatureFlag_key_key" ON "FeatureFlag"("key");

-- CreateIndex
CREATE INDEX "FeatureFlag_key_idx" ON "FeatureFlag"("key");

-- CreateIndex
CREATE INDEX "FeatureFlag_enabled_idx" ON "FeatureFlag"("enabled");

-- CreateIndex
CREATE UNIQUE INDEX "PlatformSetting_key_key" ON "PlatformSetting"("key");

-- CreateIndex
CREATE INDEX "PlatformSetting_key_idx" ON "PlatformSetting"("key");

-- CreateIndex
CREATE UNIQUE INDEX "LawyerProfile_userId_key" ON "LawyerProfile"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "LawyerProfile_barNumber_key" ON "LawyerProfile"("barNumber");

-- CreateIndex
CREATE INDEX "LawyerProfile_verified_idx" ON "LawyerProfile"("verified");

-- CreateIndex
CREATE INDEX "LawyerProfile_isAvailable_idx" ON "LawyerProfile"("isAvailable");

-- CreateIndex
CREATE INDEX "LawyerProfile_rating_idx" ON "LawyerProfile"("rating");

-- CreateIndex
CREATE INDEX "Document_userId_idx" ON "Document"("userId");

-- CreateIndex
CREATE INDEX "Document_status_idx" ON "Document"("status");

-- CreateIndex
CREATE INDEX "Document_documentType_idx" ON "Document"("documentType");

-- CreateIndex
CREATE INDEX "Analysis_userId_idx" ON "Analysis"("userId");

-- CreateIndex
CREATE INDEX "Analysis_reviewStatus_idx" ON "Analysis"("reviewStatus");

-- CreateIndex
CREATE INDEX "Analysis_documentType_idx" ON "Analysis"("documentType");

-- CreateIndex
CREATE UNIQUE INDEX "Lead_analysisId_key" ON "Lead"("analysisId");

-- CreateIndex
CREATE INDEX "Lead_lawyerId_idx" ON "Lead"("lawyerId");

-- CreateIndex
CREATE INDEX "Lead_userId_idx" ON "Lead"("userId");

-- CreateIndex
CREATE INDEX "Lead_status_idx" ON "Lead"("status");

-- CreateIndex
CREATE INDEX "Review_lawyerId_idx" ON "Review"("lawyerId");

-- CreateIndex
CREATE UNIQUE INDEX "Review_userId_lawyerId_key" ON "Review"("userId", "lawyerId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_paymentRef_key" ON "Payment"("paymentRef");

-- CreateIndex
CREATE INDEX "Payment_userId_idx" ON "Payment"("userId");

-- CreateIndex
CREATE INDEX "Payment_status_idx" ON "Payment"("status");

-- CreateIndex
CREATE INDEX "Payment_paymentRef_idx" ON "Payment"("paymentRef");

-- CreateIndex
CREATE INDEX "OtpChallenge_email_idx" ON "OtpChallenge"("email");

-- CreateIndex
CREATE INDEX "OtpChallenge_expiresAt_idx" ON "OtpChallenge"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Consultation_paymentId_key" ON "Consultation"("paymentId");

-- CreateIndex
CREATE INDEX "Consultation_analysisId_idx" ON "Consultation"("analysisId");

-- CreateIndex
CREATE INDEX "Consultation_userId_idx" ON "Consultation"("userId");

-- CreateIndex
CREATE INDEX "Consultation_lawyerId_idx" ON "Consultation"("lawyerId");

-- CreateIndex
CREATE INDEX "Consultation_status_idx" ON "Consultation"("status");

-- CreateIndex
CREATE INDEX "LawyerAvailability_lawyerProfileId_idx" ON "LawyerAvailability"("lawyerProfileId");

-- CreateIndex
CREATE INDEX "LawyerBlockedDate_lawyerProfileId_idx" ON "LawyerBlockedDate"("lawyerProfileId");

-- CreateIndex
CREATE UNIQUE INDEX "LawyerBlockedDate_lawyerProfileId_date_key" ON "LawyerBlockedDate"("lawyerProfileId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "Appointment_paymentRef_key" ON "Appointment"("paymentRef");

-- CreateIndex
CREATE UNIQUE INDEX "Appointment_paymentId_key" ON "Appointment"("paymentId");

-- CreateIndex
CREATE INDEX "Appointment_clientUserId_idx" ON "Appointment"("clientUserId");

-- CreateIndex
CREATE INDEX "Appointment_lawyerProfileId_idx" ON "Appointment"("lawyerProfileId");

-- CreateIndex
CREATE INDEX "Appointment_status_idx" ON "Appointment"("status");

-- CreateIndex
CREATE INDEX "Appointment_startAt_idx" ON "Appointment"("startAt");

-- CreateIndex
CREATE INDEX "Appointment_analysisId_idx" ON "Appointment"("analysisId");

-- CreateIndex
CREATE UNIQUE INDEX "Appointment_lawyerProfileId_startAt_key" ON "Appointment"("lawyerProfileId", "startAt");

-- CreateIndex
CREATE INDEX "LawyerPayout_lawyerProfileId_status_idx" ON "LawyerPayout"("lawyerProfileId", "status");

-- CreateIndex
CREATE INDEX "LawyerPayout_status_idx" ON "LawyerPayout"("status");

-- CreateIndex
CREATE INDEX "LawyerPayout_createdAt_idx" ON "LawyerPayout"("createdAt");

-- CreateIndex
CREATE INDEX "LawyerPayoutItem_payoutId_idx" ON "LawyerPayoutItem"("payoutId");

-- CreateIndex
CREATE INDEX "LawyerPayoutItem_appointmentId_idx" ON "LawyerPayoutItem"("appointmentId");

-- CreateIndex
CREATE INDEX "LawyerPayoutItem_consultationId_idx" ON "LawyerPayoutItem"("consultationId");

-- CreateIndex
CREATE INDEX "AuditLog_entity_entityId_idx" ON "AuditLog"("entity", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_actorId_idx" ON "AuditLog"("actorId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_action_idx" ON "AuditLog"("action");

-- CreateIndex
CREATE INDEX "AuditLog_reasonCode_idx" ON "AuditLog"("reasonCode");

-- CreateIndex
CREATE INDEX "LegalCorpus_lawType_idx" ON "LegalCorpus"("lawType");

-- CreateIndex
CREATE INDEX "LegalCorpus_lawName_idx" ON "LegalCorpus"("lawName");

-- CreateIndex
CREATE INDEX "LegalCorpus_jurisdictionCode_idx" ON "LegalCorpus"("jurisdictionCode");

-- CreateIndex
CREATE INDEX "LegalCorpus_lawNumber_idx" ON "LegalCorpus"("lawNumber");

-- CreateIndex
CREATE INDEX "LegalCorpus_status_idx" ON "LegalCorpus"("status");

-- CreateIndex
CREATE INDEX "LegalCorpus_lawName_articleNumber_idx" ON "LegalCorpus"("lawName", "articleNumber");

-- CreateIndex
CREATE UNIQUE INDEX "LegalCorpus_law_article_uniq" ON "LegalCorpus"("lawName", "articleNumber");

-- CreateIndex
CREATE UNIQUE INDEX "PracticeArea_slug_key" ON "PracticeArea"("slug");

-- CreateIndex
CREATE INDEX "PracticeArea_parentId_idx" ON "PracticeArea"("parentId");

-- CreateIndex
CREATE INDEX "PracticeArea_isActive_idx" ON "PracticeArea"("isActive");

-- CreateIndex
CREATE UNIQUE INDEX "Jurisdiction_code_key" ON "Jurisdiction"("code");

-- CreateIndex
CREATE INDEX "Jurisdiction_country_idx" ON "Jurisdiction"("country");

-- CreateIndex
CREATE INDEX "Jurisdiction_region_idx" ON "Jurisdiction"("region");

-- CreateIndex
CREATE INDEX "Jurisdiction_parentId_idx" ON "Jurisdiction"("parentId");

-- CreateIndex
CREATE INDEX "LawyerPracticeArea_lawyerProfileId_idx" ON "LawyerPracticeArea"("lawyerProfileId");

-- CreateIndex
CREATE INDEX "LawyerPracticeArea_practiceAreaId_idx" ON "LawyerPracticeArea"("practiceAreaId");

-- CreateIndex
CREATE UNIQUE INDEX "LawyerPracticeArea_lawyerProfileId_practiceAreaId_key" ON "LawyerPracticeArea"("lawyerProfileId", "practiceAreaId");

-- CreateIndex
CREATE UNIQUE INDEX "LegalQuestion_slug_key" ON "LegalQuestion"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "LegalQuestion_matterId_key" ON "LegalQuestion"("matterId");

-- CreateIndex
CREATE UNIQUE INDEX "LegalQuestion_intakeId_key" ON "LegalQuestion"("intakeId");

-- CreateIndex
CREATE INDEX "LegalQuestion_userId_idx" ON "LegalQuestion"("userId");

-- CreateIndex
CREATE INDEX "LegalQuestion_visibility_idx" ON "LegalQuestion"("visibility");

-- CreateIndex
CREATE INDEX "LegalQuestion_status_idx" ON "LegalQuestion"("status");

-- CreateIndex
CREATE INDEX "LegalQuestion_practiceAreaId_idx" ON "LegalQuestion"("practiceAreaId");

-- CreateIndex
CREATE INDEX "LegalQuestion_jurisdictionId_idx" ON "LegalQuestion"("jurisdictionId");

-- CreateIndex
CREATE INDEX "LegalQuestion_moderationStatus_idx" ON "LegalQuestion"("moderationStatus");

-- CreateIndex
CREATE INDEX "LegalQuestion_createdAt_idx" ON "LegalQuestion"("createdAt");

-- CreateIndex
CREATE INDEX "LegalQuestion_canonicalQuestionId_idx" ON "LegalQuestion"("canonicalQuestionId");

-- CreateIndex
CREATE INDEX "LegalQuestion_sourceType_idx" ON "LegalQuestion"("sourceType");

-- CreateIndex
CREATE INDEX "LegalQuestion_isCanonical_idx" ON "LegalQuestion"("isCanonical");

-- CreateIndex
CREATE INDEX "LegalQuestion_topicId_idx" ON "LegalQuestion"("topicId");

-- CreateIndex
CREATE INDEX "LegalQuestion_legalIssueId_idx" ON "LegalQuestion"("legalIssueId");

-- CreateIndex
CREATE INDEX "LegalQuestion_clusterId_idx" ON "LegalQuestion"("clusterId");

-- CreateIndex
CREATE INDEX "LegalAnswer_questionId_idx" ON "LegalAnswer"("questionId");

-- CreateIndex
CREATE INDEX "LegalAnswer_lawyerId_idx" ON "LegalAnswer"("lawyerId");

-- CreateIndex
CREATE INDEX "LegalAnswer_moderationStatus_idx" ON "LegalAnswer"("moderationStatus");

-- CreateIndex
CREATE INDEX "LegalAnswer_answerType_idx" ON "LegalAnswer"("answerType");

-- CreateIndex
CREATE INDEX "LegalAnswer_reviewStatus_idx" ON "LegalAnswer"("reviewStatus");

-- CreateIndex
CREATE INDEX "LegalAnswer_qualityLevel_idx" ON "LegalAnswer"("qualityLevel");

-- CreateIndex
CREATE INDEX "LegalAnswer_knowledgeReviewerId_idx" ON "LegalAnswer"("knowledgeReviewerId");

-- CreateIndex
CREATE INDEX "LegalAnswer_createdAt_idx" ON "LegalAnswer"("createdAt");

-- CreateIndex
CREATE INDEX "QuestionVote_questionId_idx" ON "QuestionVote"("questionId");

-- CreateIndex
CREATE UNIQUE INDEX "QuestionVote_questionId_userId_key" ON "QuestionVote"("questionId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "LegalIntake_matterId_key" ON "LegalIntake"("matterId");

-- CreateIndex
CREATE INDEX "LegalIntake_userId_idx" ON "LegalIntake"("userId");

-- CreateIndex
CREATE INDEX "LegalIntake_status_idx" ON "LegalIntake"("status");

-- CreateIndex
CREATE INDEX "LegalIntake_createdAt_idx" ON "LegalIntake"("createdAt");

-- CreateIndex
CREATE INDEX "LegalIntakeMessage_intakeId_idx" ON "LegalIntakeMessage"("intakeId");

-- CreateIndex
CREATE INDEX "LegalIntakeMessage_createdAt_idx" ON "LegalIntakeMessage"("createdAt");

-- CreateIndex
CREATE INDEX "LegalIntakeRecommendedLawyer_intakeId_idx" ON "LegalIntakeRecommendedLawyer"("intakeId");

-- CreateIndex
CREATE INDEX "LegalIntakeRecommendedLawyer_lawyerProfileId_idx" ON "LegalIntakeRecommendedLawyer"("lawyerProfileId");

-- CreateIndex
CREATE INDEX "LegalIntakeRecommendedLawyer_matchScore_idx" ON "LegalIntakeRecommendedLawyer"("matchScore");

-- CreateIndex
CREATE UNIQUE INDEX "LegalIntakeRecommendedLawyer_intakeId_lawyerProfileId_key" ON "LegalIntakeRecommendedLawyer"("intakeId", "lawyerProfileId");

-- CreateIndex
CREATE INDEX "LegalMatter_clientId_idx" ON "LegalMatter"("clientId");

-- CreateIndex
CREATE INDEX "LegalMatter_lawyerId_idx" ON "LegalMatter"("lawyerId");

-- CreateIndex
CREATE INDEX "LegalMatter_serviceId_idx" ON "LegalMatter"("serviceId");

-- CreateIndex
CREATE INDEX "LegalMatter_status_idx" ON "LegalMatter"("status");

-- CreateIndex
CREATE INDEX "LegalMatter_createdAt_idx" ON "LegalMatter"("createdAt");

-- CreateIndex
CREATE INDEX "MatterDocument_matterId_idx" ON "MatterDocument"("matterId");

-- CreateIndex
CREATE INDEX "DocumentAnalysis_userId_idx" ON "DocumentAnalysis"("userId");

-- CreateIndex
CREATE INDEX "DocumentAnalysis_createdAt_idx" ON "DocumentAnalysis"("createdAt");

-- CreateIndex
CREATE INDEX "Notification_userId_readAt_idx" ON "Notification"("userId", "readAt");

-- CreateIndex
CREATE INDEX "Notification_createdAt_idx" ON "Notification"("createdAt");

-- CreateIndex
CREATE INDEX "Conversation_clientUserId_idx" ON "Conversation"("clientUserId");

-- CreateIndex
CREATE INDEX "Conversation_lawyerId_idx" ON "Conversation"("lawyerId");

-- CreateIndex
CREATE INDEX "Conversation_matterId_idx" ON "Conversation"("matterId");

-- CreateIndex
CREATE INDEX "Conversation_lastMessageAt_idx" ON "Conversation"("lastMessageAt");

-- CreateIndex
CREATE UNIQUE INDEX "Conversation_clientUserId_lawyerId_matterId_key" ON "Conversation"("clientUserId", "lawyerId", "matterId");

-- CreateIndex
CREATE INDEX "Message_conversationId_createdAt_idx" ON "Message"("conversationId", "createdAt");

-- CreateIndex
CREATE INDEX "Message_senderId_idx" ON "Message"("senderId");

-- CreateIndex
CREATE UNIQUE INDEX "LawyerReputation_lawyerId_key" ON "LawyerReputation"("lawyerId");

-- CreateIndex
CREATE INDEX "ContentReport_entityType_entityId_idx" ON "ContentReport"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "ContentReport_status_idx" ON "ContentReport"("status");

-- CreateIndex
CREATE UNIQUE INDEX "LegalSource_citationId_key" ON "LegalSource"("citationId");

-- CreateIndex
CREATE INDEX "LegalSource_jurisdictionId_idx" ON "LegalSource"("jurisdictionId");

-- CreateIndex
CREATE INDEX "LegalSource_practiceAreaId_idx" ON "LegalSource"("practiceAreaId");

-- CreateIndex
CREATE INDEX "LegalSource_sourceType_idx" ON "LegalSource"("sourceType");

-- CreateIndex
CREATE INDEX "LegalSource_status_idx" ON "LegalSource"("status");

-- CreateIndex
CREATE INDEX "LegalSource_country_idx" ON "LegalSource"("country");

-- CreateIndex
CREATE INDEX "LegalSourceSection_sourceId_idx" ON "LegalSourceSection"("sourceId");

-- CreateIndex
CREATE INDEX "LegalSourceSection_articleNumber_idx" ON "LegalSourceSection"("articleNumber");

-- CreateIndex
CREATE INDEX "AIAnalysisLog_userId_idx" ON "AIAnalysisLog"("userId");

-- CreateIndex
CREATE INDEX "AIAnalysisLog_intakeId_idx" ON "AIAnalysisLog"("intakeId");

-- CreateIndex
CREATE INDEX "AIAnalysisLog_questionId_idx" ON "AIAnalysisLog"("questionId");

-- CreateIndex
CREATE INDEX "AIAnalysisLog_createdAt_idx" ON "AIAnalysisLog"("createdAt");

-- CreateIndex
CREATE INDEX "AnswerCitation_answerId_idx" ON "AnswerCitation"("answerId");

-- CreateIndex
CREATE INDEX "AnswerCitation_sourceId_idx" ON "AnswerCitation"("sourceId");

-- CreateIndex
CREATE INDEX "AnswerCitation_sectionId_idx" ON "AnswerCitation"("sectionId");

-- CreateIndex
CREATE INDEX "AnswerCitation_isValidated_idx" ON "AnswerCitation"("isValidated");

-- CreateIndex
CREATE UNIQUE INDEX "LegalTopic_slug_key" ON "LegalTopic"("slug");

-- CreateIndex
CREATE INDEX "LegalTopic_practiceAreaId_idx" ON "LegalTopic"("practiceAreaId");

-- CreateIndex
CREATE INDEX "LegalTopic_isActive_idx" ON "LegalTopic"("isActive");

-- CreateIndex
CREATE UNIQUE INDEX "LegalIssue_slug_key" ON "LegalIssue"("slug");

-- CreateIndex
CREATE INDEX "LegalIssue_topicId_idx" ON "LegalIssue"("topicId");

-- CreateIndex
CREATE INDEX "LegalIssue_isActive_idx" ON "LegalIssue"("isActive");

-- CreateIndex
CREATE UNIQUE INDEX "QuestionCluster_canonicalQuestionId_key" ON "QuestionCluster"("canonicalQuestionId");

-- CreateIndex
CREATE INDEX "QuestionCluster_practiceAreaId_idx" ON "QuestionCluster"("practiceAreaId");

-- CreateIndex
CREATE INDEX "QuestionCluster_jurisdictionId_idx" ON "QuestionCluster"("jurisdictionId");

-- CreateIndex
CREATE INDEX "AnswerVersion_answerId_idx" ON "AnswerVersion"("answerId");

-- CreateIndex
CREATE INDEX "AnswerVersion_versionNumber_idx" ON "AnswerVersion"("versionNumber");

-- CreateIndex
CREATE UNIQUE INDEX "KnowledgeGap_draftQuestionId_key" ON "KnowledgeGap"("draftQuestionId");

-- CreateIndex
CREATE INDEX "KnowledgeGap_status_idx" ON "KnowledgeGap"("status");

-- CreateIndex
CREATE INDEX "KnowledgeGap_searchCount_idx" ON "KnowledgeGap"("searchCount" DESC);

-- CreateIndex
CREATE INDEX "KnowledgeGap_jurisdictionId_idx" ON "KnowledgeGap"("jurisdictionId");

-- CreateIndex
CREATE INDEX "KnowledgeGap_practiceAreaId_idx" ON "KnowledgeGap"("practiceAreaId");

-- CreateIndex
CREATE INDEX "QAFeedback_questionId_idx" ON "QAFeedback"("questionId");

-- CreateIndex
CREATE INDEX "QAFeedback_userId_idx" ON "QAFeedback"("userId");

-- CreateIndex
CREATE INDEX "QAFeedback_helpful_idx" ON "QAFeedback"("helpful");

-- CreateIndex
CREATE UNIQUE INDEX "QAFeedback_questionId_userId_key" ON "QAFeedback"("questionId", "userId");

-- CreateIndex
CREATE INDEX "QAGenerationJob_status_idx" ON "QAGenerationJob"("status");

-- CreateIndex
CREATE INDEX "QAGenerationJob_sourceId_idx" ON "QAGenerationJob"("sourceId");

-- CreateIndex
CREATE INDEX "QAGenerationJob_createdById_idx" ON "QAGenerationJob"("createdById");

-- CreateIndex
CREATE INDEX "QAGenerationJob_createdAt_idx" ON "QAGenerationJob"("createdAt");

-- CreateIndex
CREATE INDEX "SourceChangeImpact_sourceId_idx" ON "SourceChangeImpact"("sourceId");

-- CreateIndex
CREATE INDEX "SourceChangeImpact_status_idx" ON "SourceChangeImpact"("status");

-- CreateIndex
CREATE INDEX "SourceChangeImpact_createdAt_idx" ON "SourceChangeImpact"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Service_slug_key" ON "Service"("slug");

-- CreateIndex
CREATE INDEX "Service_category_idx" ON "Service"("category");

-- CreateIndex
CREATE INDEX "Service_isActive_idx" ON "Service"("isActive");

-- CreateIndex
CREATE INDEX "Service_practiceAreaId_idx" ON "Service"("practiceAreaId");

-- CreateIndex
CREATE INDEX "ServiceRequirement_serviceId_idx" ON "ServiceRequirement"("serviceId");

-- CreateIndex
CREATE UNIQUE INDEX "LegalProcedure_previousVersionId_key" ON "LegalProcedure"("previousVersionId");

-- CreateIndex
CREATE INDEX "LegalProcedure_serviceId_idx" ON "LegalProcedure"("serviceId");

-- CreateIndex
CREATE INDEX "LegalProcedure_status_idx" ON "LegalProcedure"("status");

-- CreateIndex
CREATE UNIQUE INDEX "LegalProcedure_serviceId_version_key" ON "LegalProcedure"("serviceId", "version");

-- CreateIndex
CREATE INDEX "ProcedureStep_procedureId_idx" ON "ProcedureStep"("procedureId");

-- CreateIndex
CREATE INDEX "ProcedureStep_sortOrder_idx" ON "ProcedureStep"("sortOrder");

-- CreateIndex
CREATE INDEX "ServiceSourceCitation_serviceId_idx" ON "ServiceSourceCitation"("serviceId");

-- CreateIndex
CREATE INDEX "ServiceSourceCitation_procedureStepId_idx" ON "ServiceSourceCitation"("procedureStepId");

-- CreateIndex
CREATE INDEX "ServiceSourceCitation_corpusId_idx" ON "ServiceSourceCitation"("corpusId");

-- CreateIndex
CREATE INDEX "ServiceSourceCitation_legalSourceId_idx" ON "ServiceSourceCitation"("legalSourceId");

-- CreateIndex
CREATE INDEX "ServiceEligibilityRule_serviceId_idx" ON "ServiceEligibilityRule"("serviceId");

-- CreateIndex
CREATE INDEX "ServiceEligibilityRule_kind_idx" ON "ServiceEligibilityRule"("kind");

-- CreateIndex
CREATE INDEX "ServiceEligibilityRule_isActive_idx" ON "ServiceEligibilityRule"("isActive");

-- CreateIndex
CREATE INDEX "EligibilityCheck_serviceId_idx" ON "EligibilityCheck"("serviceId");

-- CreateIndex
CREATE INDEX "EligibilityCheck_userId_idx" ON "EligibilityCheck"("userId");

-- CreateIndex
CREATE INDEX "EligibilityCheck_matterId_idx" ON "EligibilityCheck"("matterId");

-- CreateIndex
CREATE UNIQUE INDEX "MatterWorkflow_matterId_key" ON "MatterWorkflow"("matterId");

-- CreateIndex
CREATE INDEX "MatterWorkflow_matterId_idx" ON "MatterWorkflow"("matterId");

-- CreateIndex
CREATE INDEX "MatterWorkflow_status_idx" ON "MatterWorkflow"("status");

-- CreateIndex
CREATE INDEX "MatterStep_workflowId_idx" ON "MatterStep"("workflowId");

-- CreateIndex
CREATE INDEX "MatterStep_status_idx" ON "MatterStep"("status");

-- CreateIndex
CREATE INDEX "MatterTask_stepId_idx" ON "MatterTask"("stepId");

-- CreateIndex
CREATE UNIQUE INDEX "ContractTemplate_slug_key" ON "ContractTemplate"("slug");

-- CreateIndex
CREATE INDEX "ContractTemplate_category_idx" ON "ContractTemplate"("category");

-- CreateIndex
CREATE INDEX "ContractTemplate_isActive_idx" ON "ContractTemplate"("isActive");

-- CreateIndex
CREATE INDEX "ContractTemplate_riskLevel_idx" ON "ContractTemplate"("riskLevel");

-- CreateIndex
CREATE INDEX "ContractField_templateId_idx" ON "ContractField"("templateId");

-- CreateIndex
CREATE INDEX "ContractField_stepNumber_idx" ON "ContractField"("stepNumber");

-- CreateIndex
CREATE UNIQUE INDEX "ContractField_templateId_slug_key" ON "ContractField"("templateId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "GeneratedContract_contractNumber_key" ON "GeneratedContract"("contractNumber");

-- CreateIndex
CREATE INDEX "GeneratedContract_templateId_idx" ON "GeneratedContract"("templateId");

-- CreateIndex
CREATE INDEX "GeneratedContract_userId_idx" ON "GeneratedContract"("userId");

-- CreateIndex
CREATE INDEX "GeneratedContract_status_idx" ON "GeneratedContract"("status");

-- CreateIndex
CREATE INDEX "GeneratedContract_contractNumber_idx" ON "GeneratedContract"("contractNumber");

-- CreateIndex
CREATE INDEX "GeneratedContract_createdAt_idx" ON "GeneratedContract"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "WorkspaceMember_userId_key" ON "WorkspaceMember"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "WorkspaceMember_workspaceId_userId_key" ON "WorkspaceMember"("workspaceId", "userId");

-- CreateIndex
CREATE INDEX "ValetCase_workspaceId_idx" ON "ValetCase"("workspaceId");

-- CreateIndex
CREATE INDEX "ValetCase_status_idx" ON "ValetCase"("status");

-- CreateIndex
CREATE INDEX "ValetCase_caseType_idx" ON "ValetCase"("caseType");

-- CreateIndex
CREATE INDEX "ValetCase_clientName_idx" ON "ValetCase"("clientName");

-- CreateIndex
CREATE INDEX "CaseParty_caseId_idx" ON "CaseParty"("caseId");

-- CreateIndex
CREATE INDEX "ValetLegalTemplate_workspaceId_idx" ON "ValetLegalTemplate"("workspaceId");

-- CreateIndex
CREATE INDEX "ValetLegalTemplate_category_idx" ON "ValetLegalTemplate"("category");

-- CreateIndex
CREATE INDEX "ValetLegalTemplate_status_idx" ON "ValetLegalTemplate"("status");

-- CreateIndex
CREATE INDEX "TemplateField_templateId_idx" ON "TemplateField"("templateId");

-- CreateIndex
CREATE INDEX "ValetDocument_caseId_idx" ON "ValetDocument"("caseId");

-- CreateIndex
CREATE INDEX "ValetDocument_workspaceId_idx" ON "ValetDocument"("workspaceId");

-- CreateIndex
CREATE INDEX "ValetDocument_status_idx" ON "ValetDocument"("status");

-- CreateIndex
CREATE INDEX "DocumentVersion_documentId_idx" ON "DocumentVersion"("documentId");

-- CreateIndex
CREATE INDEX "DocumentComment_documentId_idx" ON "DocumentComment"("documentId");

-- CreateIndex
CREATE INDEX "DocumentApproval_documentId_idx" ON "DocumentApproval"("documentId");

-- CreateIndex
CREATE INDEX "Hearing_caseId_idx" ON "Hearing"("caseId");

-- CreateIndex
CREATE INDEX "Hearing_date_idx" ON "Hearing"("date");

-- CreateIndex
CREATE INDEX "Deadline_caseId_idx" ON "Deadline"("caseId");

-- CreateIndex
CREATE INDEX "Deadline_dueDate_idx" ON "Deadline"("dueDate");

-- CreateIndex
CREATE INDEX "ValetAuditLog_workspaceId_idx" ON "ValetAuditLog"("workspaceId");

-- CreateIndex
CREATE INDEX "ValetAuditLog_caseId_idx" ON "ValetAuditLog"("caseId");

-- CreateIndex
CREATE INDEX "ValetAuditLog_action_idx" ON "ValetAuditLog"("action");

-- CreateIndex
CREATE INDEX "ValetAuditLog_createdAt_idx" ON "ValetAuditLog"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "LegalAgreementTemplate_slug_key" ON "LegalAgreementTemplate"("slug");

-- CreateIndex
CREATE INDEX "LegalAgreementTemplate_isActive_idx" ON "LegalAgreementTemplate"("isActive");

-- CreateIndex
CREATE UNIQUE INDEX "LegalAgreementDispatch_refNo_key" ON "LegalAgreementDispatch"("refNo");

-- CreateIndex
CREATE INDEX "LegalAgreementDispatch_status_idx" ON "LegalAgreementDispatch"("status");

-- CreateIndex
CREATE INDEX "LegalAgreementDispatch_createdById_idx" ON "LegalAgreementDispatch"("createdById");

-- CreateIndex
CREATE INDEX "LegalAgreementDispatch_parentId_idx" ON "LegalAgreementDispatch"("parentId");

-- CreateIndex
CREATE INDEX "LegalAgreementDispatch_sentAt_idx" ON "LegalAgreementDispatch"("sentAt");

-- CreateIndex
CREATE UNIQUE INDEX "LegalAgreementSigner_tokenHash_key" ON "LegalAgreementSigner"("tokenHash");

-- CreateIndex
CREATE INDEX "LegalAgreementSigner_dispatchId_idx" ON "LegalAgreementSigner"("dispatchId");

-- CreateIndex
CREATE INDEX "LegalAgreementSigner_signerEmail_idx" ON "LegalAgreementSigner"("signerEmail");

-- CreateIndex
CREATE INDEX "LegalAgreementEvent_dispatchId_createdAt_idx" ON "LegalAgreementEvent"("dispatchId", "createdAt");

-- AddForeignKey
ALTER TABLE "StaffPermission" ADD CONSTRAINT "StaffPermission_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LawyerProfile" ADD CONSTRAINT "LawyerProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Analysis" ADD CONSTRAINT "Analysis_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Analysis" ADD CONSTRAINT "Analysis_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_lawyerId_fkey" FOREIGN KEY ("lawyerId") REFERENCES "LawyerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_analysisId_fkey" FOREIGN KEY ("analysisId") REFERENCES "Analysis"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Review" ADD CONSTRAINT "Review_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Review" ADD CONSTRAINT "Review_lawyerId_fkey" FOREIGN KEY ("lawyerId") REFERENCES "LawyerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Consultation" ADD CONSTRAINT "Consultation_analysisId_fkey" FOREIGN KEY ("analysisId") REFERENCES "Analysis"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Consultation" ADD CONSTRAINT "Consultation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Consultation" ADD CONSTRAINT "Consultation_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LawyerAvailability" ADD CONSTRAINT "LawyerAvailability_lawyerProfileId_fkey" FOREIGN KEY ("lawyerProfileId") REFERENCES "LawyerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LawyerBlockedDate" ADD CONSTRAINT "LawyerBlockedDate_lawyerProfileId_fkey" FOREIGN KEY ("lawyerProfileId") REFERENCES "LawyerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_clientUserId_fkey" FOREIGN KEY ("clientUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_lawyerProfileId_fkey" FOREIGN KEY ("lawyerProfileId") REFERENCES "LawyerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_analysisId_fkey" FOREIGN KEY ("analysisId") REFERENCES "Analysis"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LawyerPayout" ADD CONSTRAINT "LawyerPayout_lawyerProfileId_fkey" FOREIGN KEY ("lawyerProfileId") REFERENCES "LawyerProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LawyerPayoutItem" ADD CONSTRAINT "LawyerPayoutItem_payoutId_fkey" FOREIGN KEY ("payoutId") REFERENCES "LawyerPayout"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LawyerPayoutItem" ADD CONSTRAINT "LawyerPayoutItem_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LawyerPayoutItem" ADD CONSTRAINT "LawyerPayoutItem_consultationId_fkey" FOREIGN KEY ("consultationId") REFERENCES "Consultation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PracticeArea" ADD CONSTRAINT "PracticeArea_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "PracticeArea"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Jurisdiction" ADD CONSTRAINT "Jurisdiction_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Jurisdiction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LawyerPracticeArea" ADD CONSTRAINT "LawyerPracticeArea_lawyerProfileId_fkey" FOREIGN KEY ("lawyerProfileId") REFERENCES "LawyerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LawyerPracticeArea" ADD CONSTRAINT "LawyerPracticeArea_practiceAreaId_fkey" FOREIGN KEY ("practiceAreaId") REFERENCES "PracticeArea"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalQuestion" ADD CONSTRAINT "LegalQuestion_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalQuestion" ADD CONSTRAINT "LegalQuestion_practiceAreaId_fkey" FOREIGN KEY ("practiceAreaId") REFERENCES "PracticeArea"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalQuestion" ADD CONSTRAINT "LegalQuestion_jurisdictionId_fkey" FOREIGN KEY ("jurisdictionId") REFERENCES "Jurisdiction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalQuestion" ADD CONSTRAINT "LegalQuestion_matterId_fkey" FOREIGN KEY ("matterId") REFERENCES "LegalMatter"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalQuestion" ADD CONSTRAINT "LegalQuestion_intakeId_fkey" FOREIGN KEY ("intakeId") REFERENCES "LegalIntake"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalQuestion" ADD CONSTRAINT "LegalQuestion_canonicalQuestionId_fkey" FOREIGN KEY ("canonicalQuestionId") REFERENCES "LegalQuestion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalQuestion" ADD CONSTRAINT "LegalQuestion_clusterId_fkey" FOREIGN KEY ("clusterId") REFERENCES "QuestionCluster"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalQuestion" ADD CONSTRAINT "LegalQuestion_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "LegalTopic"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalQuestion" ADD CONSTRAINT "LegalQuestion_legalIssueId_fkey" FOREIGN KEY ("legalIssueId") REFERENCES "LegalIssue"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalAnswer" ADD CONSTRAINT "LegalAnswer_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "LegalQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalAnswer" ADD CONSTRAINT "LegalAnswer_lawyerId_fkey" FOREIGN KEY ("lawyerId") REFERENCES "LawyerProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalAnswer" ADD CONSTRAINT "LegalAnswer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalAnswer" ADD CONSTRAINT "LegalAnswer_jurisdictionId_fkey" FOREIGN KEY ("jurisdictionId") REFERENCES "Jurisdiction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalAnswer" ADD CONSTRAINT "LegalAnswer_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalAnswer" ADD CONSTRAINT "LegalAnswer_knowledgeReviewerId_fkey" FOREIGN KEY ("knowledgeReviewerId") REFERENCES "LawyerProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionVote" ADD CONSTRAINT "QuestionVote_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "LegalQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionVote" ADD CONSTRAINT "QuestionVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalIntake" ADD CONSTRAINT "LegalIntake_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalIntake" ADD CONSTRAINT "LegalIntake_recommendedPracticeAreaId_fkey" FOREIGN KEY ("recommendedPracticeAreaId") REFERENCES "PracticeArea"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalIntake" ADD CONSTRAINT "LegalIntake_recommendedJurisdictionId_fkey" FOREIGN KEY ("recommendedJurisdictionId") REFERENCES "Jurisdiction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalIntake" ADD CONSTRAINT "LegalIntake_matterId_fkey" FOREIGN KEY ("matterId") REFERENCES "LegalMatter"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalIntakeMessage" ADD CONSTRAINT "LegalIntakeMessage_intakeId_fkey" FOREIGN KEY ("intakeId") REFERENCES "LegalIntake"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalIntakeMessage" ADD CONSTRAINT "LegalIntakeMessage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalIntakeRecommendedLawyer" ADD CONSTRAINT "LegalIntakeRecommendedLawyer_intakeId_fkey" FOREIGN KEY ("intakeId") REFERENCES "LegalIntake"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalIntakeRecommendedLawyer" ADD CONSTRAINT "LegalIntakeRecommendedLawyer_lawyerProfileId_fkey" FOREIGN KEY ("lawyerProfileId") REFERENCES "LawyerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalMatter" ADD CONSTRAINT "LegalMatter_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalMatter" ADD CONSTRAINT "LegalMatter_lawyerId_fkey" FOREIGN KEY ("lawyerId") REFERENCES "LawyerProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalMatter" ADD CONSTRAINT "LegalMatter_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalMatter" ADD CONSTRAINT "LegalMatter_practiceAreaId_fkey" FOREIGN KEY ("practiceAreaId") REFERENCES "PracticeArea"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalMatter" ADD CONSTRAINT "LegalMatter_jurisdictionId_fkey" FOREIGN KEY ("jurisdictionId") REFERENCES "Jurisdiction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatterDocument" ADD CONSTRAINT "MatterDocument_matterId_fkey" FOREIGN KEY ("matterId") REFERENCES "LegalMatter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatterDocument" ADD CONSTRAINT "MatterDocument_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentAnalysis" ADD CONSTRAINT "DocumentAnalysis_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_clientUserId_fkey" FOREIGN KEY ("clientUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_lawyerId_fkey" FOREIGN KEY ("lawyerId") REFERENCES "LawyerProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_matterId_fkey" FOREIGN KEY ("matterId") REFERENCES "LegalMatter"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LawyerReputation" ADD CONSTRAINT "LawyerReputation_lawyerId_fkey" FOREIGN KEY ("lawyerId") REFERENCES "LawyerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentReport" ADD CONSTRAINT "ContentReport_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalSource" ADD CONSTRAINT "LegalSource_jurisdictionId_fkey" FOREIGN KEY ("jurisdictionId") REFERENCES "Jurisdiction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalSource" ADD CONSTRAINT "LegalSource_practiceAreaId_fkey" FOREIGN KEY ("practiceAreaId") REFERENCES "PracticeArea"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalSourceSection" ADD CONSTRAINT "LegalSourceSection_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "LegalSource"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAnalysisLog" ADD CONSTRAINT "AIAnalysisLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnswerCitation" ADD CONSTRAINT "AnswerCitation_answerId_fkey" FOREIGN KEY ("answerId") REFERENCES "LegalAnswer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnswerCitation" ADD CONSTRAINT "AnswerCitation_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "LegalSource"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnswerCitation" ADD CONSTRAINT "AnswerCitation_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "LegalSourceSection"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnswerCitation" ADD CONSTRAINT "AnswerCitation_jurisdictionId_fkey" FOREIGN KEY ("jurisdictionId") REFERENCES "Jurisdiction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalTopic" ADD CONSTRAINT "LegalTopic_practiceAreaId_fkey" FOREIGN KEY ("practiceAreaId") REFERENCES "PracticeArea"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalIssue" ADD CONSTRAINT "LegalIssue_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "LegalTopic"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionCluster" ADD CONSTRAINT "QuestionCluster_practiceAreaId_fkey" FOREIGN KEY ("practiceAreaId") REFERENCES "PracticeArea"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionCluster" ADD CONSTRAINT "QuestionCluster_jurisdictionId_fkey" FOREIGN KEY ("jurisdictionId") REFERENCES "Jurisdiction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionCluster" ADD CONSTRAINT "QuestionCluster_canonicalQuestionId_fkey" FOREIGN KEY ("canonicalQuestionId") REFERENCES "LegalQuestion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnswerVersion" ADD CONSTRAINT "AnswerVersion_answerId_fkey" FOREIGN KEY ("answerId") REFERENCES "LegalAnswer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnowledgeGap" ADD CONSTRAINT "KnowledgeGap_jurisdictionId_fkey" FOREIGN KEY ("jurisdictionId") REFERENCES "Jurisdiction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnowledgeGap" ADD CONSTRAINT "KnowledgeGap_practiceAreaId_fkey" FOREIGN KEY ("practiceAreaId") REFERENCES "PracticeArea"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnowledgeGap" ADD CONSTRAINT "KnowledgeGap_draftQuestionId_fkey" FOREIGN KEY ("draftQuestionId") REFERENCES "LegalQuestion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QAFeedback" ADD CONSTRAINT "QAFeedback_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "LegalQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QAFeedback" ADD CONSTRAINT "QAFeedback_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QAGenerationJob" ADD CONSTRAINT "QAGenerationJob_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "LegalSource"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QAGenerationJob" ADD CONSTRAINT "QAGenerationJob_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "LegalSourceSection"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QAGenerationJob" ADD CONSTRAINT "QAGenerationJob_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QAGenerationJob" ADD CONSTRAINT "QAGenerationJob_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SourceChangeImpact" ADD CONSTRAINT "SourceChangeImpact_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "LegalSource"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Service" ADD CONSTRAINT "Service_practiceAreaId_fkey" FOREIGN KEY ("practiceAreaId") REFERENCES "PracticeArea"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Service" ADD CONSTRAINT "Service_jurisdictionId_fkey" FOREIGN KEY ("jurisdictionId") REFERENCES "Jurisdiction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceRequirement" ADD CONSTRAINT "ServiceRequirement_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalProcedure" ADD CONSTRAINT "LegalProcedure_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalProcedure" ADD CONSTRAINT "LegalProcedure_previousVersionId_fkey" FOREIGN KEY ("previousVersionId") REFERENCES "LegalProcedure"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProcedureStep" ADD CONSTRAINT "ProcedureStep_procedureId_fkey" FOREIGN KEY ("procedureId") REFERENCES "LegalProcedure"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceSourceCitation" ADD CONSTRAINT "ServiceSourceCitation_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceSourceCitation" ADD CONSTRAINT "ServiceSourceCitation_procedureStepId_fkey" FOREIGN KEY ("procedureStepId") REFERENCES "ProcedureStep"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceSourceCitation" ADD CONSTRAINT "ServiceSourceCitation_legalSourceId_fkey" FOREIGN KEY ("legalSourceId") REFERENCES "LegalSource"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceSourceCitation" ADD CONSTRAINT "ServiceSourceCitation_corpusId_fkey" FOREIGN KEY ("corpusId") REFERENCES "LegalCorpus"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceEligibilityRule" ADD CONSTRAINT "ServiceEligibilityRule_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EligibilityCheck" ADD CONSTRAINT "EligibilityCheck_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EligibilityCheck" ADD CONSTRAINT "EligibilityCheck_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatterWorkflow" ADD CONSTRAINT "MatterWorkflow_matterId_fkey" FOREIGN KEY ("matterId") REFERENCES "LegalMatter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatterWorkflow" ADD CONSTRAINT "MatterWorkflow_procedureId_fkey" FOREIGN KEY ("procedureId") REFERENCES "LegalProcedure"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatterWorkflow" ADD CONSTRAINT "MatterWorkflow_currentStepId_fkey" FOREIGN KEY ("currentStepId") REFERENCES "MatterStep"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatterStep" ADD CONSTRAINT "MatterStep_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "MatterWorkflow"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatterStep" ADD CONSTRAINT "MatterStep_procedureStepId_fkey" FOREIGN KEY ("procedureStepId") REFERENCES "ProcedureStep"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatterTask" ADD CONSTRAINT "MatterTask_stepId_fkey" FOREIGN KEY ("stepId") REFERENCES "MatterStep"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContractField" ADD CONSTRAINT "ContractField_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "ContractTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeneratedContract" ADD CONSTRAINT "GeneratedContract_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "ContractTemplate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeneratedContract" ADD CONSTRAINT "GeneratedContract_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeneratedContract" ADD CONSTRAINT "GeneratedContract_reviewedByUserId_fkey" FOREIGN KEY ("reviewedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeneratedContract" ADD CONSTRAINT "GeneratedContract_parentContractId_fkey" FOREIGN KEY ("parentContractId") REFERENCES "GeneratedContract"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkspaceMember" ADD CONSTRAINT "WorkspaceMember_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ValetCase" ADD CONSTRAINT "ValetCase_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseParty" ADD CONSTRAINT "CaseParty_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "ValetCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ValetLegalTemplate" ADD CONSTRAINT "ValetLegalTemplate_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TemplateField" ADD CONSTRAINT "TemplateField_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "ValetLegalTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ValetDocument" ADD CONSTRAINT "ValetDocument_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "ValetCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ValetDocument" ADD CONSTRAINT "ValetDocument_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "ValetLegalTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentVersion" ADD CONSTRAINT "DocumentVersion_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "ValetDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentVersion" ADD CONSTRAINT "DocumentVersion_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "ValetLegalTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentComment" ADD CONSTRAINT "DocumentComment_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "ValetDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentApproval" ADD CONSTRAINT "DocumentApproval_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "ValetDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ValetAttachment" ADD CONSTRAINT "ValetAttachment_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "ValetCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Hearing" ADD CONSTRAINT "Hearing_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "ValetCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deadline" ADD CONSTRAINT "Deadline_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "ValetCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ValetTask" ADD CONSTRAINT "ValetTask_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "ValetCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ValetAuditLog" ADD CONSTRAINT "ValetAuditLog_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ValetAuditLog" ADD CONSTRAINT "ValetAuditLog_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "ValetCase"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ValetBillingRecord" ADD CONSTRAINT "ValetBillingRecord_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalAgreementDispatch" ADD CONSTRAINT "LegalAgreementDispatch_templateSlug_fkey" FOREIGN KEY ("templateSlug") REFERENCES "LegalAgreementTemplate"("slug") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalAgreementDispatch" ADD CONSTRAINT "LegalAgreementDispatch_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "LegalAgreementDispatch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalAgreementSigner" ADD CONSTRAINT "LegalAgreementSigner_dispatchId_fkey" FOREIGN KEY ("dispatchId") REFERENCES "LegalAgreementDispatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalAgreementEvent" ADD CONSTRAINT "LegalAgreementEvent_dispatchId_fkey" FOREIGN KEY ("dispatchId") REFERENCES "LegalAgreementDispatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalAgreementEvent" ADD CONSTRAINT "LegalAgreementEvent_signerId_fkey" FOREIGN KEY ("signerId") REFERENCES "LegalAgreementSigner"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ============================================================================
-- UAE baseline additions (pgvector RAG + integrity constraints)
-- Mirrors src/lib/pgvector-setup-sql.ts (parity-guarded by
-- tests/pgvector-sql-parity.test.ts). Idempotent + non-destructive.
-- ============================================================================
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
ALTER TABLE "LegalCorpus" ADD COLUMN IF NOT EXISTS embedding vector(768);
CREATE INDEX IF NOT EXISTS "LegalCorpus_embedding_idx"
     ON "LegalCorpus" USING hnsw (embedding vector_cosine_ops);
CREATE UNIQUE INDEX IF NOT EXISTS "LegalCorpus_law_article_uniq"
     ON "LegalCorpus" ("lawName", "articleNumber");
DO $$ BEGIN
  ALTER TABLE "Appointment" ADD CONSTRAINT "no_overlapping_appointments"
    EXCLUDE USING gist (
      "lawyerProfileId" WITH =,
      tsrange("startAt", "endAt") WITH &&
    ) WHERE ("status" IN ('PENDING_PAYMENT', 'PAID', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED'));
EXCEPTION WHEN duplicate_table THEN NULL; WHEN duplicate_object THEN NULL; WHEN undefined_table THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "QuestionVote" ADD CONSTRAINT "QuestionVote_value_valid"
    CHECK (value IN (-1, 1));
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_table THEN NULL; END $$;
CREATE OR REPLACE FUNCTION match_legal_corpus(
  query_embedding vector(768),
  match_threshold float DEFAULT 0.5,
  match_count int DEFAULT 8
)
RETURNS TABLE (
  id text,
  "lawName" text,
  "lawType" text,
  "articleNumber" text,
  title text,
  content text,
  similarity float
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    lc.id           AS id,
    lc."lawName"    AS "lawName",
    lc."lawType"    AS "lawType",
    lc."articleNumber" AS "articleNumber",
    lc.title        AS title,
    lc.content      AS content,
    1 - (lc.embedding <=> query_embedding) AS similarity
  FROM "LegalCorpus" lc
  WHERE lc.embedding <=> query_embedding < 1 - match_threshold
    AND lc.status = 'in_force'
  ORDER BY lc.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;
