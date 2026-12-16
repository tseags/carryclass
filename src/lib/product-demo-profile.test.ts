import { describe, expect, it } from "vitest";
import {
  PRODUCT_DEMO_VENDOR_NAME,
  isProductDemoDirectLinkOnly,
  productDemoCanonicalSlug,
  productDemoGroupKey,
} from "./product-demo-profile";

describe("isProductDemoDirectLinkOnly", () => {
  it("matches the stable demo name", () => {
    expect(
      isProductDemoDirectLinkOnly({
        name: PRODUCT_DEMO_VENDOR_NAME,
        slug: "anything",
      })
    ).toBe(true);
  });

  it("matches the demo slug prefix", () => {
    expect(
      isProductDemoDirectLinkOnly({
        name: "Other",
        slug: "carryclass-product-demo-san-diego-abcdef0123",
      })
    ).toBe(true);
  });

  it("ignores normal instructors", () => {
    expect(
      isProductDemoDirectLinkOnly({
        name: "McBride Firearms",
        slug: "mcbride-s-firearms-safety-proficiency-training-8725d15669",
      })
    ).toBe(false);
  });
});

describe("productDemoCanonicalSlug", () => {
  it("is stable for the email group key", () => {
    expect(productDemoGroupKey()).toBe("email:product-demo@getcarryclass.com");
    expect(productDemoCanonicalSlug()).toBe("carryclass-product-demo-5f7acc7ddf");
  });
});
