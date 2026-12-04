import { isAddress, type Address } from "viem";
import { z } from "zod";

/** Số tiền MockVND: chuỗi số nguyên không âm, không có số 0 đứng đầu. Trả về bigint. */
export const amountSchema = z
  .string()
  .regex(/^(0|[1-9][0-9]*)$/, "Số tiền phải là chuỗi số nguyên không âm")
  .transform((value) => BigInt(value));

/** Địa chỉ EVM 20 byte, kiểm tra checksum. */
export const evmAddressSchema: z.ZodType<Address> = z
  .string()
  .refine((value): value is Address => isAddress(value), "Địa chỉ EVM không hợp lệ");
