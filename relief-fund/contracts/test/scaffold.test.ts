import { expect } from "chai";
import hre from "hardhat";

describe("scaffold", function () {
  it("kết nối được node local với chainId Hardhat", async function () {
    const { ethers } = await hre.network.create();
    expect(Number((await ethers.provider.getNetwork()).chainId)).to.equal(31337);
  });
});
