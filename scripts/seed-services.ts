/**
 * Service Catalog Seed Script — M2 (Decision §6)
 *
 * Reads data/services.ts and upserts services + requirements + procedures +
 * steps + citations into the DB. Idempotent via slug + version + sortOrder.
 *
 * Usage:
 *   npm run db:seed-services
 *   # or: npx tsx scripts/seed-services.ts
 *
 * Citations reference LegalCorpus rows by their slug in
 * data/uae-corpus.ts (the `id` field). If a corpus row doesn't exist,
 * the citation is silently skipped (with a console warning).
 */

import { PrismaClient } from "@prisma/client";
import { SERVICES, type ServiceSourceCitationSeed } from "../data/services";

const prisma = new PrismaClient();

async function main() {
  console.log(`[seed-services] Starting seed of ${SERVICES.length} services...`);

  let servicesCreated = 0;
  let servicesUpdated = 0;
  let requirementsCreated = 0;
  let proceduresCreated = 0;
  let stepsCreated = 0;
  let citationsCreated = 0;
  let citationsSkipped = 0;

  for (const svc of SERVICES) {
    // Resolve practiceAreaId from slug
    let practiceAreaId: string | null = null;
    if (svc.practiceAreaSlug) {
      const pa = await prisma.practiceArea.findUnique({
        where: { slug: svc.practiceAreaSlug },
        select: { id: true },
      });
      if (!pa) {
        console.warn(
          `[seed-services] WARNING: PracticeArea slug "${svc.practiceAreaSlug}" not found for service "${svc.slug}". Service will be created without a practice area.`,
        );
      } else {
        practiceAreaId = pa.id;
      }
    }

    // Resolve jurisdictionId from code
    let jurisdictionId: string | null = null;
    if (svc.jurisdictionCode) {
      const j = await prisma.jurisdiction.findUnique({
        where: { code: svc.jurisdictionCode },
        select: { id: true },
      });
      if (!j) {
        console.warn(
          `[seed-services] WARNING: Jurisdiction code "${svc.jurisdictionCode}" not found for service "${svc.slug}". Service will be created without a jurisdiction.`,
        );
      } else {
        jurisdictionId = j.id;
      }
    }

    // Check if service already exists (to decide create vs update + clean up old requirements/citations)
    const existingService = await prisma.service.findUnique({
      where: { slug: svc.slug },
      include: { requirements: true, procedures: true, citations: true },
    });

    const service = await prisma.service.upsert({
      where: { slug: svc.slug },
      update: {
        nameAr: svc.nameAr,
        nameEn: svc.nameEn,
        descriptionAr: svc.descriptionAr ?? null,
        descriptionEn: svc.descriptionEn ?? null,
        category: svc.category,
        practiceAreaId,
        jurisdictionId,
        deliveryMode: svc.deliveryMode,
        priceAed: svc.priceAed,
        estimatedHours: svc.estimatedHours ?? null,
        isActive: svc.isActive,
        sortOrder: svc.sortOrder,
      },
      create: {
        slug: svc.slug,
        nameAr: svc.nameAr,
        nameEn: svc.nameEn,
        descriptionAr: svc.descriptionAr ?? null,
        descriptionEn: svc.descriptionEn ?? null,
        category: svc.category,
        practiceAreaId,
        jurisdictionId,
        deliveryMode: svc.deliveryMode,
        priceAed: svc.priceAed,
        estimatedHours: svc.estimatedHours ?? null,
        isActive: svc.isActive,
        sortOrder: svc.sortOrder,
      },
    });

    if (existingService) {
      servicesUpdated++;
      // Delete existing requirements + citations (we'll re-create them)
      await prisma.serviceRequirement.deleteMany({ where: { serviceId: service.id } });
      await prisma.serviceSourceCitation.deleteMany({ where: { serviceId: service.id } });
    } else {
      servicesCreated++;
    }

    // Create requirements
    for (const req of svc.requirements) {
      await prisma.serviceRequirement.create({
        data: {
          serviceId: service.id,
          documentNameAr: req.documentNameAr,
          documentNameEn: req.documentNameEn,
          descriptionAr: req.descriptionAr ?? null,
          descriptionEn: req.descriptionEn ?? null,
          isRequired: req.isRequired ?? true,
          acceptFormats: req.acceptFormats ?? ["pdf", "jpg", "png"],
          maxFileSizeMb: req.maxFileSizeMb ?? 10,
          sortOrder: req.sortOrder,
        },
      });
      requirementsCreated++;
    }

    // Create or update the procedure (version 1)
    const existingProcedure = existingService?.procedures.find((p) => p.version === 1);
    const procedure = existingProcedure
      ? await prisma.legalProcedure.update({
          where: { id: existingProcedure.id },
          data: {
            nameAr: svc.procedure.nameAr,
            nameEn: svc.procedure.nameEn,
            descriptionAr: svc.procedure.descriptionAr ?? null,
            descriptionEn: svc.procedure.descriptionEn ?? null,
            status: "active",
          },
        })
      : await prisma.legalProcedure.create({
          data: {
            serviceId: service.id,
            version: 1,
            nameAr: svc.procedure.nameAr,
            nameEn: svc.procedure.nameEn,
            descriptionAr: svc.procedure.descriptionAr ?? null,
            descriptionEn: svc.procedure.descriptionEn ?? null,
            status: "active",
          },
        });
    if (!existingProcedure) proceduresCreated++;

    // Delete existing steps (we'll re-create them)
    if (existingProcedure) {
      await prisma.procedureStep.deleteMany({ where: { procedureId: procedure.id } });
    }

    // Create steps
    for (const step of svc.procedure.steps) {
      const createdStep = await prisma.procedureStep.create({
        data: {
          procedureId: procedure.id,
          sortOrder: step.sortOrder,
          nameAr: step.nameAr,
          nameEn: step.nameEn,
          descriptionAr: step.descriptionAr ?? null,
          descriptionEn: step.descriptionEn ?? null,
          requiresDocumentUpload: step.requiresDocumentUpload ?? false,
          requiresSignature: step.requiresSignature ?? false,
          requiresNotary: step.requiresNotary ?? false,
          requiresExternalSystem: step.requiresExternalSystem ?? false,
          externalSystem: step.externalSystem ?? null,
          estimatedHours: step.estimatedHours ?? null,
        },
      });
      stepsCreated++;

      // Create step-level citations
      if (step.citations) {
        for (const cit of step.citations) {
          const result = await resolveAndCreateCitation(cit, service.id, createdStep.id);
          if (result === "created") citationsCreated++;
          else citationsSkipped++;
        }
      }
    }

    // Create service-level citations
    if (svc.citations) {
      for (const cit of svc.citations) {
        const result = await resolveAndCreateCitation(cit, service.id, null);
        if (result === "created") citationsCreated++;
        else citationsSkipped++;
      }
    }

    console.log(`[seed-services] ✓ ${svc.slug}: ${svc.requirements.length} reqs, ${svc.procedure.steps.length} steps`);
  }

  console.log(`\n[seed-services] Done.`);
  console.log(`  Services: ${servicesCreated} created, ${servicesUpdated} updated`);
  console.log(`  Requirements: ${requirementsCreated}`);
  console.log(`  Procedures: ${proceduresCreated} created`);
  console.log(`  Steps: ${stepsCreated}`);
  console.log(`  Citations: ${citationsCreated} created, ${citationsSkipped} skipped (corpus slug not found)`);
}

async function resolveAndCreateCitation(
  cit: ServiceSourceCitationSeed,
  serviceId: string,
  procedureStepId: string | null,
): Promise<"created" | "skipped"> {
  if (!cit.corpusSlug) return "skipped";

  const corpus = await prisma.legalCorpus.findUnique({
    where: { id: cit.corpusSlug },
    select: { id: true },
  });
  if (!corpus) {
    console.warn(`[seed-services]   ⚠ Citation skipped: corpus slug "${cit.corpusSlug}" not found`);
    return "skipped";
  }

  await prisma.serviceSourceCitation.create({
    data: {
      serviceId,
      procedureStepId,
      corpusId: corpus.id,
      articleLabel: cit.articleLabel ?? null,
      contextAr: cit.contextAr ?? null,
      contextEn: cit.contextEn ?? null,
    },
  });
  return "created";
}

main()
  .catch((e) => {
    console.error("[seed-services] FAILED:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
