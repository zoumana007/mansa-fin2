import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import type {
  ArchiveCatalogCategoryDto,
  CreateCatalogCategoryDto,
  CreateCatalogItemDto,
  CreateCatalogOptionDto,
  CreateCatalogVariantDto,
  UpdateCatalogItemDto,
  UpdateCatalogOptionDto,
  UpdateCatalogVariantDto,
} from "./dto/catalog.dto.js";

@Injectable()
export class MerchantCatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string) {
    const merchant = await this.requireMerchant(userId);
    const items = await this.prisma.catalogItem.findMany({
      where: { merchantProfileId: merchant.id },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: 100,
    });
    return items.map((item) => this.serialize(item));
  }

  async listCategories(userId: string) {
    const merchant = await this.requireMerchant(userId);
    return this.prisma.catalogCategory.findMany({
      where: { merchantProfileId: merchant.id },
      orderBy: [{ parentId: "asc" }, { name: "asc" }],
      take: 200,
    });
  }

  async createCategory(input: CreateCatalogCategoryDto, userId: string) {
    const merchant = await this.requireMerchant(userId);
    const name = input.name.trim();
    const key = name
      .normalize("NFKD")
      .replaceAll(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replaceAll(/[^a-z0-9]+/g, "-")
      .replaceAll(/^-|-$/g, "");
    if (key.length < 2)
      throw new BadRequestException("Category name must contain letters or numbers");
    if (
      input.parentId !== undefined &&
      (await this.prisma.catalogCategory.findFirst({
        where: { id: input.parentId, merchantProfileId: merchant.id, status: "ACTIVE" },
      })) === null
    )
      throw new BadRequestException("Active parent category not found");
    try {
      return await this.prisma.$transaction(async (database) => {
        const category = await database.catalogCategory.create({
          data: {
            publicReference: `catg_${randomUUID().replaceAll("-", "")}`,
            merchantProfileId: merchant.id,
            name,
            key,
            ...(input.parentId === undefined ? {} : { parentId: input.parentId }),
          },
        });
        await database.merchantAudit.create({
          data: {
            merchantProfileId: merchant.id,
            actorUserId: userId,
            action: "merchant.catalog.category.create",
            newValue: {
              categoryReference: category.publicReference,
              parentId: category.parentId,
              name: category.name,
              version: category.version,
            },
          },
        });
        return category;
      });
    } catch (error) {
      if (this.isPrismaCode(error, "P2002"))
        throw new ConflictException("Category already exists in this merchant catalog");
      throw error;
    }
  }

  async archiveCategory(categoryId: string, input: ArchiveCatalogCategoryDto, userId: string) {
    const merchant = await this.requireMerchant(userId);
    return this.prisma.$transaction(async (database) => {
      const current = await database.catalogCategory.findFirst({
        where: { id: categoryId, merchantProfileId: merchant.id },
      });
      if (current === null) throw new NotFoundException("Catalog category not found");
      if (current.status === "ARCHIVED")
        throw new BadRequestException("Catalog category is already archived");
      if (current.version !== input.expectedVersion)
        throw new ConflictException("Catalog category was modified by another request");
      const [items, children] = await Promise.all([
        database.catalogItem.count({
          where: { merchantProfileId: merchant.id, categoryId, status: { not: "ARCHIVED" } },
        }),
        database.catalogCategory.count({
          where: { merchantProfileId: merchant.id, parentId: categoryId, status: "ACTIVE" },
        }),
      ]);
      if (items > 0 || children > 0)
        throw new BadRequestException("Move or archive active items and child categories first");
      const changed = await database.catalogCategory.updateMany({
        where: { id: categoryId, merchantProfileId: merchant.id, version: input.expectedVersion },
        data: { status: "ARCHIVED", version: { increment: 1 } },
      });
      if (changed.count !== 1)
        throw new ConflictException("Catalog category was modified by another request");
      const updated = await database.catalogCategory.findUniqueOrThrow({
        where: { id: categoryId },
      });
      await database.merchantAudit.create({
        data: {
          merchantProfileId: merchant.id,
          actorUserId: userId,
          action: "merchant.catalog.category.archive",
          previousValue: {
            categoryReference: current.publicReference,
            status: current.status,
            version: current.version,
          },
          newValue: {
            categoryReference: updated.publicReference,
            status: updated.status,
            version: updated.version,
          },
        },
      });
      return updated;
    });
  }

  async create(input: CreateCatalogItemDto, userId: string) {
    const merchant = await this.requireMerchant(userId);
    if (input.currencyCode !== merchant.currencyCode)
      throw new BadRequestException("Catalog currency must match the merchant currency");
    if (
      input.categoryId !== undefined &&
      (await this.prisma.catalogCategory.findFirst({
        where: { id: input.categoryId, merchantProfileId: merchant.id, status: "ACTIVE" },
      })) === null
    )
      throw new BadRequestException("Active catalog category not found");
    try {
      return await this.prisma.$transaction(async (database) => {
        const item = await database.catalogItem.create({
          data: {
            publicReference: `cat_${randomUUID().replaceAll("-", "")}`,
            merchantProfileId: merchant.id,
            ...(input.categoryId === undefined ? {} : { categoryId: input.categoryId }),
            type: input.type,
            name: input.name.trim(),
            description: input.description?.trim() ?? null,
            sku: input.sku ?? null,
            barcode: input.barcode ?? null,
            priceAmount: BigInt(input.priceAmount),
            currencyCode: input.currencyCode,
            unit: input.unit.trim(),
          },
        });
        await database.merchantAudit.create({
          data: {
            merchantProfileId: merchant.id,
            actorUserId: userId,
            action: "merchant.catalog.item.create",
            newValue: {
              catalogItemReference: item.publicReference,
              type: item.type,
              status: item.status,
              sku: item.sku,
              priceAmount: item.priceAmount.toString(),
              currencyCode: item.currencyCode,
            },
          },
        });
        return this.serialize(item);
      });
    } catch (error) {
      if (this.isPrismaCode(error, "P2002"))
        throw new ConflictException("SKU or barcode already exists in this merchant catalog");
      throw error;
    }
  }

  async update(itemId: string, input: UpdateCatalogItemDto, userId: string) {
    const merchant = await this.requireMerchant(userId);
    const { expectedVersion, ...changes } = input;
    if (Object.keys(changes).length === 0)
      throw new BadRequestException("At least one catalog field must be changed");
    if (
      input.categoryId !== undefined &&
      (await this.prisma.catalogCategory.findFirst({
        where: { id: input.categoryId, merchantProfileId: merchant.id, status: "ACTIVE" },
      })) === null
    )
      throw new BadRequestException("Active catalog category not found");

    try {
      return await this.prisma.$transaction(async (database) => {
        const current = await database.catalogItem.findFirst({
          where: { id: itemId, merchantProfileId: merchant.id },
        });
        if (current === null) throw new NotFoundException("Catalog item not found");
        if (current.version !== expectedVersion)
          throw new ConflictException("Catalog item was modified by another request");
        if (current.status === "ARCHIVED")
          throw new BadRequestException("Archived catalog items cannot be changed");
        if (input.status !== undefined && !this.canTransition(current.status, input.status))
          throw new BadRequestException(
            `Catalog status cannot change from ${current.status} to ${input.status}`,
          );

        const result = await database.catalogItem.updateMany({
          where: { id: itemId, merchantProfileId: merchant.id, version: expectedVersion },
          data: {
            ...(input.type === undefined ? {} : { type: input.type }),
            ...(input.name === undefined ? {} : { name: input.name.trim() }),
            ...(input.description === undefined ? {} : { description: input.description.trim() }),
            ...(input.sku === undefined ? {} : { sku: input.sku }),
            ...(input.barcode === undefined ? {} : { barcode: input.barcode }),
            ...(input.priceAmount === undefined ? {} : { priceAmount: BigInt(input.priceAmount) }),
            ...(input.unit === undefined ? {} : { unit: input.unit.trim() }),
            ...(input.status === undefined ? {} : { status: input.status }),
            ...(input.categoryId === undefined ? {} : { categoryId: input.categoryId }),
            version: { increment: 1 },
          },
        });
        if (result.count !== 1)
          throw new ConflictException("Catalog item was modified by another request");
        const updated = await database.catalogItem.findUniqueOrThrow({ where: { id: itemId } });
        await database.merchantAudit.create({
          data: {
            merchantProfileId: merchant.id,
            actorUserId: userId,
            action: "merchant.catalog.item.update",
            previousValue: {
              catalogItemReference: current.publicReference,
              type: current.type,
              status: current.status,
              sku: current.sku,
              priceAmount: current.priceAmount.toString(),
              version: current.version,
            },
            newValue: {
              catalogItemReference: updated.publicReference,
              type: updated.type,
              status: updated.status,
              sku: updated.sku,
              priceAmount: updated.priceAmount.toString(),
              version: updated.version,
            },
          },
        });
        return this.serialize(updated);
      });
    } catch (error) {
      if (this.isPrismaCode(error, "P2002"))
        throw new ConflictException("SKU or barcode already exists in this merchant catalog");
      throw error;
    }
  }

  async listVariants(itemId: string, userId: string) {
    const merchant = await this.requireMerchant(userId);
    await this.requireCatalogItem(itemId, merchant.id);
    const variants = await this.prisma.catalogItemVariant.findMany({
      where: { merchantProfileId: merchant.id, catalogItemId: itemId },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: 100,
    });
    return variants.map((variant) => this.serializeVariant(variant));
  }

  async createVariant(itemId: string, input: CreateCatalogVariantDto, userId: string) {
    const merchant = await this.requireMerchant(userId);
    const item = await this.requireCatalogItem(itemId, merchant.id);
    if (item.status === "ARCHIVED")
      throw new BadRequestException("Archived catalog items cannot receive variants");
    if (input.currencyCode !== merchant.currencyCode)
      throw new BadRequestException("Variant currency must match the merchant currency");
    this.validateAttributes(input.attributes);
    try {
      return await this.prisma.$transaction(async (database) => {
        const variant = await database.catalogItemVariant.create({
          data: {
            publicReference: `catv_${randomUUID().replaceAll("-", "")}`,
            merchantProfileId: merchant.id,
            catalogItemId: itemId,
            name: input.name.trim(),
            attributes: input.attributes,
            sku: input.sku ?? null,
            barcode: input.barcode ?? null,
            priceAmount: BigInt(input.priceAmount),
            currencyCode: input.currencyCode,
          },
        });
        await database.merchantAudit.create({
          data: {
            merchantProfileId: merchant.id,
            actorUserId: userId,
            action: "merchant.catalog.variant.create",
            newValue: {
              variantReference: variant.publicReference,
              catalogItemReference: item.publicReference,
              status: variant.status,
              sku: variant.sku,
              priceAmount: variant.priceAmount.toString(),
              version: variant.version,
            },
          },
        });
        return this.serializeVariant(variant);
      });
    } catch (error) {
      if (this.isPrismaCode(error, "P2002"))
        throw new ConflictException("SKU or barcode already exists in this merchant catalog");
      throw error;
    }
  }

  async updateVariant(variantId: string, input: UpdateCatalogVariantDto, userId: string) {
    const merchant = await this.requireMerchant(userId);
    const { expectedVersion, ...changes } = input;
    if (Object.keys(changes).length === 0)
      throw new BadRequestException("At least one variant field must be changed");
    if (input.attributes !== undefined) this.validateAttributes(input.attributes);
    try {
      return await this.prisma.$transaction(async (database) => {
        const current = await database.catalogItemVariant.findFirst({
          where: { id: variantId, merchantProfileId: merchant.id },
        });
        if (current === null) throw new NotFoundException("Catalog variant not found");
        if (current.version !== expectedVersion)
          throw new ConflictException("Catalog variant was modified by another request");
        if (current.status === "ARCHIVED")
          throw new BadRequestException("Archived catalog variants cannot be changed");
        if (input.status !== undefined && !this.canTransition(current.status, input.status))
          throw new BadRequestException(
            `Catalog variant status cannot change from ${current.status} to ${input.status}`,
          );
        const changed = await database.catalogItemVariant.updateMany({
          where: { id: variantId, merchantProfileId: merchant.id, version: expectedVersion },
          data: {
            ...(input.name === undefined ? {} : { name: input.name.trim() }),
            ...(input.attributes === undefined ? {} : { attributes: input.attributes }),
            ...(input.sku === undefined ? {} : { sku: input.sku }),
            ...(input.barcode === undefined ? {} : { barcode: input.barcode }),
            ...(input.priceAmount === undefined ? {} : { priceAmount: BigInt(input.priceAmount) }),
            ...(input.status === undefined ? {} : { status: input.status }),
            version: { increment: 1 },
          },
        });
        if (changed.count !== 1)
          throw new ConflictException("Catalog variant was modified by another request");
        const updated = await database.catalogItemVariant.findUniqueOrThrow({
          where: { id: variantId },
        });
        await database.merchantAudit.create({
          data: {
            merchantProfileId: merchant.id,
            actorUserId: userId,
            action: "merchant.catalog.variant.update",
            previousValue: {
              variantReference: current.publicReference,
              status: current.status,
              sku: current.sku,
              priceAmount: current.priceAmount.toString(),
              version: current.version,
            },
            newValue: {
              variantReference: updated.publicReference,
              status: updated.status,
              sku: updated.sku,
              priceAmount: updated.priceAmount.toString(),
              version: updated.version,
            },
          },
        });
        return this.serializeVariant(updated);
      });
    } catch (error) {
      if (this.isPrismaCode(error, "P2002"))
        throw new ConflictException("SKU or barcode already exists in this merchant catalog");
      throw error;
    }
  }

  async listOptions(itemId: string, userId: string) {
    const merchant = await this.requireMerchant(userId);
    await this.requireCatalogItem(itemId, merchant.id);
    const options = await this.prisma.catalogItemOption.findMany({
      where: { merchantProfileId: merchant.id, catalogItemId: itemId },
      orderBy: [{ displayOrder: "asc" }, { id: "asc" }],
      take: 100,
    });
    return options.map((option) => this.serializeOption(option));
  }

  async createOption(itemId: string, input: CreateCatalogOptionDto, userId: string) {
    const merchant = await this.requireMerchant(userId);
    const item = await this.requireCatalogItem(itemId, merchant.id);
    if (item.status === "ARCHIVED")
      throw new BadRequestException("Archived catalog items cannot receive options");
    this.validateOptionValues(input.inputType, input.values, input.defaultValue);
    try {
      return await this.prisma.$transaction(async (database) => {
        const option = await database.catalogItemOption.create({
          data: {
            publicReference: `cato_${randomUUID().replaceAll("-", "")}`,
            merchantProfileId: merchant.id,
            catalogItemId: itemId,
            kind: input.kind,
            inputType: input.inputType,
            key: input.key,
            label: input.label.trim(),
            helpText: input.helpText?.trim() ?? null,
            required: input.required,
            ...(input.values === undefined ? {} : { values: input.values }),
            defaultValue: input.defaultValue ?? null,
            displayOrder: input.displayOrder,
            additionalPriceAmount: BigInt(input.additionalPriceAmount),
            additionalDurationMinutes: input.additionalDurationMinutes,
          },
        });
        await database.merchantAudit.create({
          data: {
            merchantProfileId: merchant.id,
            actorUserId: userId,
            action: "merchant.catalog.option.create",
            newValue: {
              optionReference: option.publicReference,
              catalogItemReference: item.publicReference,
              kind: option.kind,
              inputType: option.inputType,
              key: option.key,
              status: option.status,
              version: option.version,
            },
          },
        });
        return this.serializeOption(option);
      });
    } catch (error) {
      if (this.isPrismaCode(error, "P2002"))
        throw new ConflictException("Option key already exists for this catalog item");
      throw error;
    }
  }

  async updateOption(optionId: string, input: UpdateCatalogOptionDto, userId: string) {
    const merchant = await this.requireMerchant(userId);
    const { expectedVersion, ...changes } = input;
    if (Object.keys(changes).length === 0)
      throw new BadRequestException("At least one option field must be changed");
    return this.prisma.$transaction(async (database) => {
      const current = await database.catalogItemOption.findFirst({
        where: { id: optionId, merchantProfileId: merchant.id },
      });
      if (current === null) throw new NotFoundException("Catalog option not found");
      if (current.version !== expectedVersion)
        throw new ConflictException("Catalog option was modified by another request");
      if (current.status === "ARCHIVED")
        throw new BadRequestException("Archived catalog options cannot be changed");
      if (input.status !== undefined && !this.canTransition(current.status, input.status))
        throw new BadRequestException(
          `Catalog option status cannot change from ${current.status} to ${input.status}`,
        );
      if (input.values !== undefined)
        this.validateOptionValues(
          current.inputType,
          input.values,
          current.defaultValue ?? undefined,
        );
      const changed = await database.catalogItemOption.updateMany({
        where: { id: optionId, merchantProfileId: merchant.id, version: expectedVersion },
        data: {
          ...(input.label === undefined ? {} : { label: input.label.trim() }),
          ...(input.required === undefined ? {} : { required: input.required }),
          ...(input.values === undefined ? {} : { values: input.values }),
          ...(input.displayOrder === undefined ? {} : { displayOrder: input.displayOrder }),
          ...(input.additionalPriceAmount === undefined
            ? {}
            : { additionalPriceAmount: BigInt(input.additionalPriceAmount) }),
          ...(input.additionalDurationMinutes === undefined
            ? {}
            : { additionalDurationMinutes: input.additionalDurationMinutes }),
          ...(input.status === undefined ? {} : { status: input.status }),
          version: { increment: 1 },
        },
      });
      if (changed.count !== 1)
        throw new ConflictException("Catalog option was modified by another request");
      const updated = await database.catalogItemOption.findUniqueOrThrow({
        where: { id: optionId },
      });
      await database.merchantAudit.create({
        data: {
          merchantProfileId: merchant.id,
          actorUserId: userId,
          action: "merchant.catalog.option.update",
          previousValue: {
            optionReference: current.publicReference,
            status: current.status,
            version: current.version,
          },
          newValue: {
            optionReference: updated.publicReference,
            status: updated.status,
            version: updated.version,
          },
        },
      });
      return this.serializeOption(updated);
    });
  }

  private validateOptionValues(inputType: string, values?: string[], defaultValue?: string) {
    const selectable = inputType === "SINGLE_SELECT" || inputType === "MULTI_SELECT";
    if (selectable) {
      if (
        values === undefined ||
        values.length === 0 ||
        values.some((value) => value.trim().length === 0 || value.length > 200) ||
        new Set(values).size !== values.length
      )
        throw new BadRequestException("Select options require 1 to 50 unique bounded values");
      if (defaultValue !== undefined && !values.includes(defaultValue))
        throw new BadRequestException("Default value must belong to the allowed values");
    } else if (values !== undefined && values.length > 0)
      throw new BadRequestException("Only select options may define allowed values");
  }

  private serializeOption<T extends { additionalPriceAmount: bigint }>(option: T) {
    return { ...option, additionalPriceAmount: option.additionalPriceAmount.toString() };
  }

  private async requireCatalogItem(itemId: string, merchantProfileId: string) {
    const item = await this.prisma.catalogItem.findFirst({
      where: { id: itemId, merchantProfileId },
    });
    if (item === null) throw new NotFoundException("Catalog item not found");
    return item;
  }

  private validateAttributes(attributes: Record<string, string>) {
    const entries = Object.entries(attributes);
    if (
      entries.length < 1 ||
      entries.length > 20 ||
      entries.some(
        ([key, value]) =>
          key.trim().length < 1 ||
          key.length > 60 ||
          typeof value !== "string" ||
          value.trim().length < 1 ||
          value.length > 200,
      )
    )
      throw new BadRequestException("Variant attributes must contain 1 to 20 bounded text values");
  }

  private serializeVariant<T extends { priceAmount: bigint }>(variant: T) {
    return { ...variant, priceAmount: variant.priceAmount.toString() };
  }

  private async requireMerchant(userId: string) {
    const merchant = await this.prisma.merchantProfile.findUnique({
      where: { ownerUserId: userId },
      select: { id: true, status: true, kybStatus: true, currencyCode: true },
    });
    if (merchant === null) throw new NotFoundException("Merchant profile not found");
    if (merchant.status !== "ACTIVE" || merchant.kybStatus !== "APPROVED")
      throw new BadRequestException("Active Merchant with approved KYB is required");
    return merchant;
  }

  private serialize(item: {
    id: string;
    publicReference: string;
    categoryId: string | null;
    type: string;
    status: string;
    name: string;
    description: string | null;
    sku: string | null;
    barcode: string | null;
    priceAmount: bigint;
    currencyCode: string;
    unit: string;
    version: number;
    createdAt: Date;
    updatedAt: Date;
  }) {
    return { ...item, priceAmount: item.priceAmount.toString() };
  }

  private canTransition(current: string, next: string): boolean {
    if (current === next) return true;
    if (current === "DRAFT") return next === "ACTIVE" || next === "ARCHIVED";
    if (current === "ACTIVE") return next === "ARCHIVED";
    return false;
  }

  private isPrismaCode(error: unknown, code: string): boolean {
    return typeof error === "object" && error !== null && "code" in error && error.code === code;
  }
}
