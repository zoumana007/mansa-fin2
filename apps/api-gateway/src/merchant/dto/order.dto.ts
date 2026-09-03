import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsISO8601,
  IsInt,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
} from "class-validator";

export class CreateMerchantOrderLineDto {
  @ApiProperty() @IsUUID() catalogItemId!: string;
  @ApiProperty({ required: false }) @IsOptional() @IsUUID() catalogVariantId?: string;
  @ApiProperty({ pattern: "^[1-9][0-9]*$" }) @Matches(/^[1-9][0-9]*$/) quantity!: string;
}

export class CreateMerchantOrderDto {
  @ApiProperty({
    enum: [
      "CLIENT_APP",
      "MERCHANT_APP",
      "MERCHANT_WEB",
      "POS",
      "PUBLIC_WEB",
      "PAYMENT_LINK",
      "QR",
      "API",
      "JINI_ASSISTED",
      "JINI_VOICE_ASSISTED",
      "PUBLIC_SERVICE",
    ],
  })
  @IsIn([
    "CLIENT_APP",
    "MERCHANT_APP",
    "MERCHANT_WEB",
    "POS",
    "PUBLIC_WEB",
    "PAYMENT_LINK",
    "QR",
    "API",
    "JINI_ASSISTED",
    "JINI_VOICE_ASSISTED",
    "PUBLIC_SERVICE",
  ])
  channel!:
    | "CLIENT_APP"
    | "MERCHANT_APP"
    | "MERCHANT_WEB"
    | "POS"
    | "PUBLIC_WEB"
    | "PAYMENT_LINK"
    | "QR"
    | "API"
    | "JINI_ASSISTED"
    | "JINI_VOICE_ASSISTED"
    | "PUBLIC_SERVICE";
  @ApiProperty({
    enum: [
      "IN_STORE",
      "CLICK_AND_COLLECT",
      "CURBSIDE_PICKUP",
      "MERCHANT_DELIVERY",
      "PARTNER_DELIVERY",
      "CUSTOMER_CARRIER",
      "DIGITAL_FULFILLMENT",
      "SCHEDULED_SERVICE",
    ],
  })
  @IsIn([
    "IN_STORE",
    "CLICK_AND_COLLECT",
    "CURBSIDE_PICKUP",
    "MERCHANT_DELIVERY",
    "PARTNER_DELIVERY",
    "CUSTOMER_CARRIER",
    "DIGITAL_FULFILLMENT",
    "SCHEDULED_SERVICE",
  ])
  fulfillmentMode!:
    | "IN_STORE"
    | "CLICK_AND_COLLECT"
    | "CURBSIDE_PICKUP"
    | "MERCHANT_DELIVERY"
    | "PARTNER_DELIVERY"
    | "CUSTOMER_CARRIER"
    | "DIGITAL_FULFILLMENT"
    | "SCHEDULED_SERVICE";
  @ApiProperty({ required: false }) @IsOptional() @IsUUID() locationId?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsUUID() customerId?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsISO8601() promisedAt?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @Length(2, 500) note?: string;
  @ApiProperty({ type: [CreateMerchantOrderLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => CreateMerchantOrderLineDto)
  lines!: CreateMerchantOrderLineDto[];
}

export class TransitionMerchantOrderDto {
  @ApiProperty({
    enum: [
      "PENDING_CONFIRMATION",
      "CONFIRMED",
      "ACCEPTED",
      "IN_PREPARATION",
      "READY",
      "FULFILLED",
      "IN_DELIVERY",
      "DELIVERED",
      "COMPLETED",
      "CANCELLED",
      "REJECTED",
      "EXPIRED",
      "RETURN_REQUESTED",
      "PARTIALLY_RETURNED",
      "RETURNED",
      "CLOSED",
    ],
  })
  @IsIn([
    "PENDING_CONFIRMATION",
    "CONFIRMED",
    "ACCEPTED",
    "IN_PREPARATION",
    "READY",
    "FULFILLED",
    "IN_DELIVERY",
    "DELIVERED",
    "COMPLETED",
    "CANCELLED",
    "REJECTED",
    "EXPIRED",
    "RETURN_REQUESTED",
    "PARTIALLY_RETURNED",
    "RETURNED",
    "CLOSED",
  ])
  targetStatus!:
    | "PENDING_CONFIRMATION"
    | "CONFIRMED"
    | "ACCEPTED"
    | "IN_PREPARATION"
    | "READY"
    | "FULFILLED"
    | "IN_DELIVERY"
    | "DELIVERED"
    | "COMPLETED"
    | "CANCELLED"
    | "REJECTED"
    | "EXPIRED"
    | "RETURN_REQUESTED"
    | "PARTIALLY_RETURNED"
    | "RETURNED"
    | "CLOSED";

  @ApiProperty() @IsInt() @Min(1) expectedVersion!: number;
  @ApiProperty() @IsString() @Length(2, 500) reason!: string;
}

export class TransitionMerchantOrderLineDto {
  @ApiProperty({ enum: ["IN_PREPARATION", "READY"] })
  @IsIn(["IN_PREPARATION", "READY"])
  targetStatus!: "IN_PREPARATION" | "READY";

  @ApiProperty() @IsInt() @Min(1) expectedVersion!: number;
  @ApiProperty() @IsString() @Length(2, 500) reason!: string;
}

export class CreateOrderFulfillmentProofDto {
  @ApiProperty({ enum: ["PICKUP_HANDOFF", "DELIVERY_COMPLETION"] })
  @IsIn(["PICKUP_HANDOFF", "DELIVERY_COMPLETION"])
  kind!: "PICKUP_HANDOFF" | "DELIVERY_COMPLETION";

  @ApiProperty({
    enum: ["OTP", "QR", "CUSTOMER_CONFIRMATION", "PROVIDER_EVENT", "MANUAL_ATTESTATION"],
  })
  @IsIn(["OTP", "QR", "CUSTOMER_CONFIRMATION", "PROVIDER_EVENT", "MANUAL_ATTESTATION"])
  method!: "OTP" | "QR" | "CUSTOMER_CONFIRMATION" | "PROVIDER_EVENT" | "MANUAL_ATTESTATION";

  @ApiProperty() @IsString() @Length(4, 200) evidenceReference!: string;
  @ApiProperty() @IsInt() @Min(1) expectedOrderVersion!: number;
}

export class CreateOrderStockReservationDto {
  @ApiProperty() @IsInt() @Min(1) expectedOrderVersion!: number;
  @ApiProperty({ minimum: 60, maximum: 86400 }) @IsInt() @Min(60) @Max(86400) ttlSeconds!: number;
}

export class ReleaseOrderStockReservationDto {
  @ApiProperty() @IsInt() @Min(1) expectedVersion!: number;
  @ApiProperty() @IsString() @Length(2, 500) reason!: string;
}

export class ConsumeOrderStockReservationDto {
  @ApiProperty() @IsInt() @Min(1) expectedVersion!: number;
  @ApiProperty() @IsString() @Length(2, 500) reason!: string;
}

export class ExpireOrderStockReservationsDto {
  @ApiProperty({ minimum: 1, maximum: 100 }) @IsInt() @Min(1) @Max(100) limit!: number;
}
