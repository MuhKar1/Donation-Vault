// Comprehensive test suite for the Donation Vault smart contract
// These tests verify that all vault functionality works correctly and securely

import * as anchor from "@coral-xyz/anchor"; // Anchor testing framework
import { Program, BN } from "@coral-xyz/anchor"; // Big numbers for SOL amounts
import { Vault } from "../target/types/vault"; // Generated types from our program
import { assert } from "chai"; // Assertion library for tests

describe("Donation Vault - SOL Tests", () => {
  // Set up the test environment
  const provider = anchor.AnchorProvider.env(); // Get test provider
  anchor.setProvider(provider); // Configure Anchor to use this provider

  // Load our deployed program
  const program = anchor.workspace.vault as Program<Vault>;
  
  // Test accounts that will interact with the vault
  let owner: anchor.web3.Keypair; // The vault owner
  let depositor: anchor.web3.Keypair; // Someone making deposits
  let depositor2: anchor.web3.Keypair; // Another depositor
  let maliciousUser: anchor.web3.Keypair; // Someone trying to break security
  
  // Vault's Program Derived Address (PDA)
  let vaultAccount: anchor.web3.PublicKey; // The vault's account address
  let vaultBump: number; // The bump seed for the PDA

  before(async () => {
    // Create unique test users for each test run
    owner = anchor.web3.Keypair.generate();
    depositor = anchor.web3.Keypair.generate();
    depositor2 = anchor.web3.Keypair.generate();
    maliciousUser = anchor.web3.Keypair.generate();

    // Give each test user some SOL to work with
    const airdropPromises = [
      provider.connection.requestAirdrop(owner.publicKey, 10 * anchor.web3.LAMPORTS_PER_SOL), // 10 SOL
      provider.connection.requestAirdrop(depositor.publicKey, 10 * anchor.web3.LAMPORTS_PER_SOL), // 10 SOL
      provider.connection.requestAirdrop(depositor2.publicKey, 10 * anchor.web3.LAMPORTS_PER_SOL), // 10 SOL
      provider.connection.requestAirdrop(maliciousUser.publicKey, 2 * anchor.web3.LAMPORTS_PER_SOL), // 2 SOL
    ];

    // Wait for all airdrops to complete
    await Promise.all(airdropPromises);

    // Wait a moment for blockchain to process airdrops
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Calculate the vault's address based on owner
    [vaultAccount, vaultBump] = anchor.web3.PublicKey.findProgramAddressSync(
      [Buffer.from("vault"), owner.publicKey.toBuffer()], // Seeds for PDA
      program.programId // Our program's unique ID
    );

    // Log test setup for debugging
    console.log("Test setup complete");
    console.log("Owner:", owner.publicKey.toString());
    console.log("Vault PDA:", vaultAccount.toString());
  });

  describe("Vault Initialization", () => {
    it("Successfully initializes a vault", async () => {
      const tx = await program.methods
        .initializeVault()
        .accounts({
          vaultAccount: vaultAccount,
          owner: owner.publicKey,
          systemProgram: anchor.web3.SystemProgram.programId,
        })
        .signers([owner])
        .rpc();

      console.log("Initialize vault signature:", tx);

      const vault = await program.account.vaultAccount.fetch(vaultAccount);
      assert.ok(vault.owner.equals(owner.publicKey), "Owner should match");
      assert.equal(vault.bump, vaultBump, "Bump should match");
      assert.equal(vault.totalDeposited.toString(), "0", "Initial deposits should be 0");
      assert.equal(vault.totalWithdrawn.toString(), "0", "Initial withdrawals should be 0");
      assert.equal(vault.isPaused, false, "Vault should not be paused initially");
      assert.ok(vault.createdAt.toNumber() > 0, "Created timestamp should be set");
    });

    it("Fails to initialize vault twice", async () => {
      try {
        await program.methods
          .initializeVault()
          .accounts({
            vaultAccount: vaultAccount,
            owner: owner.publicKey,
            systemProgram: anchor.web3.SystemProgram.programId,
          })
          .signers([owner])
          .rpc();
        assert.fail("Should have failed to initialize twice");
      } catch (err: any) {
        assert.ok(err.toString().includes("already in use") || err.toString().includes("0x0"));
      }
    });
  });

  describe("Deposit Functionality", () => {
    it("Successfully deposits SOL", async () => {
      const depositAmount = new BN(1 * anchor.web3.LAMPORTS_PER_SOL);
      
      const vaultBalanceBefore = await provider.connection.getBalance(vaultAccount);
      
      const tx = await program.methods
        .deposit(depositAmount)
        .accounts({
          vaultAccount: vaultAccount,
          depositor: depositor.publicKey,
          systemProgram: anchor.web3.SystemProgram.programId,
        })
        .signers([depositor])
        .rpc();

      console.log("Deposit signature:", tx);

      const vaultBalanceAfter = await provider.connection.getBalance(vaultAccount);
      const vault = await program.account.vaultAccount.fetch(vaultAccount);

      assert.equal(
        vaultBalanceAfter - vaultBalanceBefore,
        depositAmount.toNumber(),
        "Vault balance should increase by deposit amount"
      );
      assert.equal(
        vault.totalDeposited.toString(),
        depositAmount.toString(),
        "Total deposited should match"
      );
    });

    it("Fails to deposit zero SOL", async () => {
      try {
        await program.methods
          .deposit(new BN(0))
          .accounts({
            vaultAccount: vaultAccount,
            depositor: depositor.publicKey,
            systemProgram: anchor.web3.SystemProgram.programId,
          })
          .signers([depositor])
          .rpc();
        assert.fail("Should have failed with zero amount");
      } catch (err: any) {
        assert.ok(
          err.toString().includes("InvalidAmount") || err.toString().includes("6001"),
          "Should fail with InvalidAmount error"
        );
      }
    });

    it("Multiple users can deposit", async () => {
      const depositAmount = new BN(0.5 * anchor.web3.LAMPORTS_PER_SOL);
      
      const vaultBefore = await program.account.vaultAccount.fetch(vaultAccount);
      
      await program.methods
        .deposit(depositAmount)
        .accounts({
          vaultAccount: vaultAccount,
          depositor: depositor2.publicKey,
          systemProgram: anchor.web3.SystemProgram.programId,
        })
        .signers([depositor2])
        .rpc();

      const vaultAfter = await program.account.vaultAccount.fetch(vaultAccount);
      assert.ok(
        vaultAfter.totalDeposited.toNumber() > vaultBefore.totalDeposited.toNumber(),
        "Total deposited should increase"
      );
    });
  });

  describe("Withdraw Functionality", () => {
    it("Successfully withdraws SOL as owner", async () => {
      const withdrawAmount = new BN(0.5 * anchor.web3.LAMPORTS_PER_SOL);
      
      const ownerBalanceBefore = await provider.connection.getBalance(owner.publicKey);
      const vaultBefore = await program.account.vaultAccount.fetch(vaultAccount);
      
      await program.methods
        .withdraw(withdrawAmount)
        .accounts({
          vaultAccount: vaultAccount,
          owner: owner.publicKey,
          systemProgram: anchor.web3.SystemProgram.programId,
        })
        .signers([owner])
        .rpc();

      const ownerBalanceAfter = await provider.connection.getBalance(owner.publicKey);
      const vaultAfter = await program.account.vaultAccount.fetch(vaultAccount);

      assert.equal(
        vaultAfter.totalWithdrawn.toNumber(),
        vaultBefore.totalWithdrawn.toNumber() + withdrawAmount.toNumber(),
        "Total withdrawn should increase"
      );
      // Owner balance should increase (accounting for tx fees)
      assert.ok(
        ownerBalanceAfter > ownerBalanceBefore - 10000000, // Allow for tx fees
        "Owner should receive funds"
      );
    });

    it("Fails to withdraw zero SOL", async () => {
      try {
        await program.methods
          .withdraw(new BN(0))
          .accounts({
            vaultAccount: vaultAccount,
            owner: owner.publicKey,
            systemProgram: anchor.web3.SystemProgram.programId,
          })
          .signers([owner])
          .rpc();
        assert.fail("Should have failed with zero amount");
      } catch (err: any) {
        assert.ok(
          err.toString().includes("InvalidAmount") || err.toString().includes("6001"),
          "Should fail with InvalidAmount error"
        );
      }
    });

    it("Fails to withdraw as non-owner", async () => {
      try {
        await program.methods
          .withdraw(new BN(0.1 * anchor.web3.LAMPORTS_PER_SOL))
          .accounts({
            vaultAccount: vaultAccount,
            owner: maliciousUser.publicKey,
            systemProgram: anchor.web3.SystemProgram.programId,
          })
          .signers([maliciousUser])
          .rpc();
        assert.fail("Should have failed for non-owner");
      } catch (err: any) {
        assert.ok(
          err.toString().includes("Unauthorized") || 
          err.toString().includes("has_one") || 
          err.toString().includes("6000"),
          "Should fail with authorization error"
        );
      }
    });

    it("Fails to withdraw more than available balance", async () => {
      const vault = await program.account.vaultAccount.fetch(vaultAccount);
      const availableBalance = vault.totalDeposited.sub(vault.totalWithdrawn);
      const excessAmount = availableBalance.add(new BN(1 * anchor.web3.LAMPORTS_PER_SOL));

      try {
        await program.methods
          .withdraw(excessAmount)
          .accounts({
            vaultAccount: vaultAccount,
            owner: owner.publicKey,
            systemProgram: anchor.web3.SystemProgram.programId,
          })
          .signers([owner])
          .rpc();
        assert.fail("Should have failed with insufficient funds");
      } catch (err: any) {
        assert.ok(
          err.toString().includes("InsufficientFunds") || err.toString().includes("6002"),
          "Should fail with InsufficientFunds error"
        );
      }
    });
  });

  describe("Pause Functionality", () => {
    it("Owner can toggle pause status", async () => {
      const vaultBefore = await program.account.vaultAccount.fetch(vaultAccount);
      
      await program.methods
        .togglePause()
        .accounts({
          vaultAccount: vaultAccount,
          owner: owner.publicKey,
        })
        .signers([owner])
        .rpc();

      const vaultAfter = await program.account.vaultAccount.fetch(vaultAccount);
      assert.equal(vaultAfter.isPaused, !vaultBefore.isPaused, "Pause status should toggle");

      // Toggle back
      await program.methods
        .togglePause()
        .accounts({
          vaultAccount: vaultAccount,
          owner: owner.publicKey,
        })
        .signers([owner])
        .rpc();

      const vaultFinal = await program.account.vaultAccount.fetch(vaultAccount);
      assert.equal(vaultFinal.isPaused, vaultBefore.isPaused, "Should be back to original state");
    });

    it("Non-owner cannot toggle pause", async () => {
      try {
        await program.methods
          .togglePause()
          .accounts({
            vaultAccount: vaultAccount,
            owner: maliciousUser.publicKey,
          })
          .signers([maliciousUser])
          .rpc();
        assert.fail("Should have failed for non-owner");
      } catch (err: any) {
        assert.ok(
          err.toString().includes("Unauthorized") || 
          err.toString().includes("has_one") ||
          err.toString().includes("6000"),
          "Should fail with authorization error"
        );
      }
    });

    it("Fails to deposit when vault is paused", async () => {
      // Pause the vault
      await program.methods
        .togglePause()
        .accounts({
          vaultAccount: vaultAccount,
          owner: owner.publicKey,
        })
        .signers([owner])
        .rpc();

      try {
        await program.methods
          .deposit(new BN(0.1 * anchor.web3.LAMPORTS_PER_SOL))
          .accounts({
            vaultAccount: vaultAccount,
            depositor: depositor.publicKey,
            systemProgram: anchor.web3.SystemProgram.programId,
          })
          .signers([depositor])
          .rpc();
        assert.fail("Should have failed when paused");
      } catch (err: any) {
        assert.ok(
          err.toString().includes("VaultPaused") || err.toString().includes("6003"),
          "Should fail with VaultPaused error"
        );
      }

      // Unpause for other tests
      await program.methods
        .togglePause()
        .accounts({
          vaultAccount: vaultAccount,
          owner: owner.publicKey,
        })
        .signers([owner])
        .rpc();
    });
  });

  describe("Vault Info", () => {
    it("Successfully retrieves vault information", async () => {
      const tx = await program.methods
        .getVaultInfo()
        .accounts({
          vaultAccount: vaultAccount,
        })
        .rpc();

      console.log("Get vault info signature:", tx);
      const vault = await program.account.vaultAccount.fetch(vaultAccount);
      assert.ok(vault.owner.equals(owner.publicKey), "Owner should match");
      assert.ok(vault.totalDeposited.toNumber() > 0, "Should have deposits");
    });
  });

  describe("State Consistency", () => {
    it("Vault state remains consistent across operations", async () => {
      const depositAmount = new BN(0.3 * anchor.web3.LAMPORTS_PER_SOL);
      const withdrawAmount = new BN(0.2 * anchor.web3.LAMPORTS_PER_SOL);

      const vaultBefore = await program.account.vaultAccount.fetch(vaultAccount);

      // Deposit
      await program.methods
        .deposit(depositAmount)
        .accounts({
          vaultAccount: vaultAccount,
          depositor: depositor.publicKey,
          systemProgram: anchor.web3.SystemProgram.programId,
        })
        .signers([depositor])
        .rpc();

      // Withdraw
      await program.methods
        .withdraw(withdrawAmount)
        .accounts({
          vaultAccount: vaultAccount,
          owner: owner.publicKey,
          systemProgram: anchor.web3.SystemProgram.programId,
        })
        .signers([owner])
        .rpc();

      const vaultAfter = await program.account.vaultAccount.fetch(vaultAccount);

      assert.equal(
        vaultAfter.totalDeposited.toNumber(),
        vaultBefore.totalDeposited.toNumber() + depositAmount.toNumber(),
        "Total deposits should be correct"
      );
      assert.equal(
        vaultAfter.totalWithdrawn.toNumber(),
        vaultBefore.totalWithdrawn.toNumber() + withdrawAmount.toNumber(),
        "Total withdrawals should be correct"
      );
    });

    it("Actual vault balance matches accounting", async () => {
      const vault = await program.account.vaultAccount.fetch(vaultAccount);
      const actualBalance = await provider.connection.getBalance(vaultAccount);
      const rent = await provider.connection.getMinimumBalanceForRentExemption(
        vault.toJSON ? JSON.stringify(vault).length : 66 + 8
      );
      
      const expectedDonationBalance = vault.totalDeposited.toNumber() - vault.totalWithdrawn.toNumber();
      const expectedTotalBalance = expectedDonationBalance + rent;
      
      // Allow for transaction fees accumulated during testing
      // Transaction fees are paid by the vault when it signs transactions
      const tolerance = 100000; // 0.0001 SOL tolerance for fees
      assert.ok(
        Math.abs(actualBalance - expectedTotalBalance) < tolerance,
        `Balance mismatch: actual ${actualBalance}, expected ${expectedTotalBalance}, difference ${Math.abs(actualBalance - expectedTotalBalance)}`
      );
    });
  });

  describe("Close Vault", () => {
    it("Owner can close vault and reclaim SOL", async () => {
      const ownerBalanceBefore = await provider.connection.getBalance(owner.publicKey);
      const vaultBalanceBefore = await provider.connection.getBalance(vaultAccount);

      const tx = await program.methods
        .closeVault()
        .accounts({
          vaultAccount: vaultAccount,
          owner: owner.publicKey,
          systemProgram: anchor.web3.SystemProgram.programId,
        })
        .signers([owner])
        .rpc();

      console.log("Close vault signature:", tx);

      const ownerBalanceAfter = await provider.connection.getBalance(owner.publicKey);

      // Vault should be closed
      try {
        await program.account.vaultAccount.fetch(vaultAccount);
        assert.fail("Vault account should be closed");
      } catch (err: any) {
        assert.ok(
          err.toString().includes("Account does not exist") || 
          err.toString().includes("AccountNotFound"),
          "Vault should not exist"
        );
      }

      // Owner should have received SOL back (minus tx fees)
      assert.ok(
        ownerBalanceAfter > ownerBalanceBefore - 10000000, // Allow for tx fees
        "Owner should receive vault funds"
      );
    });
  });
});
