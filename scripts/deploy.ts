/**
 * Example deployment and interaction script for the Donation Vault
 * This script demonstrates how to:
 * 1. Deploy the program
 * 2. Initialize a vault
 * 3. Create token accounts
 * 4. Deposit tokens
 * 5. Withdraw tokens
 */

import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { Vault } from "../target/types/vault";
import { 
  createMint, 
  createAccount, 
  mintTo, 
  getAccount,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";

async function main() {
  // Configure the client to use the local cluster
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const program = anchor.workspace.vault as Program<Vault>;
  
  console.log("Program ID:", program.programId.toString());
  console.log("Wallet:", provider.wallet.publicKey.toString());

  // Create a new keypair for the vault owner (or use existing wallet)
  const owner = provider.wallet as anchor.Wallet;
  
  console.log("\n🏗️  Setting up test environment...");
  
  // Create a test token mint
  const mint = await createMint(
    provider.connection,
    owner.payer,
    owner.publicKey,
    null,
    9 // 9 decimals
  );
  
  console.log("Created mint:", mint.toString());

  // Derive vault PDA
  const [vaultAccount] = anchor.web3.PublicKey.findProgramAddressSync(
    [Buffer.from("vault"), owner.publicKey.toBuffer()],
    program.programId
  );
  
  console.log("Vault PDA:", vaultAccount.toString());

  // Create token accounts
  const ownerTokenAccount = await createAccount(
    provider.connection,
    owner.payer,
    mint,
    owner.publicKey
  );
  
  const vaultTokenAccount = await createAccount(
    provider.connection,
    owner.payer,
    mint,
    vaultAccount
  );
  
  console.log("Owner token account:", ownerTokenAccount.toString());
  console.log("Vault token account:", vaultTokenAccount.toString());

  // Mint some tokens to the owner for testing
  await mintTo(
    provider.connection,
    owner.payer,
    mint,
    ownerTokenAccount,
    owner.publicKey,
    1000 * 10**9 // 1000 tokens
  );
  
  console.log("Minted 1000 tokens to owner");

  try {
    console.log("\n🚀 Initializing vault...");
    
    // Initialize the vault
    const initTx = await program.methods
      .initializeVault()
      .accounts({
        vaultAccount,
        owner: owner.publicKey,
        systemProgram: anchor.web3.SystemProgram.programId,
      })
      .rpc();
    
    console.log("Vault initialized! Transaction:", initTx);
    
    // Check vault state
    const vaultData = await program.account.vaultAccount.fetch(vaultAccount);
    console.log("Vault owner:", vaultData.owner.toString());
    console.log("Vault paused:", vaultData.isPaused);
    console.log("Total deposited:", vaultData.totalDeposited.toString());

    console.log("\n💰 Making a deposit...");
    
    // Make a deposit
    const depositAmount = new anchor.BN(500 * 10**9); // 500 tokens
    const depositTx = await program.methods
      .deposit(depositAmount)
      .accounts({
        vaultAccount,
        vaultTokenAccount,
        depositorTokenAccount: ownerTokenAccount,
        depositor: owner.publicKey,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .rpc();
    
    console.log("Deposited 500 tokens! Transaction:", depositTx);
    
    // Check balances
    const vaultTokenAccountData = await getAccount(provider.connection, vaultTokenAccount);
    const ownerTokenAccountData = await getAccount(provider.connection, ownerTokenAccount);
    
    console.log("Vault balance:", vaultTokenAccountData.amount.toString());
    console.log("Owner balance:", ownerTokenAccountData.amount.toString());

    console.log("\n💸 Making a withdrawal...");
    
    // Make a withdrawal
    const withdrawAmount = new anchor.BN(200 * 10**9); // 200 tokens
    const withdrawTx = await program.methods
      .withdraw(withdrawAmount)
      .accounts({
        vaultAccount,
        vaultTokenAccount,
        ownerTokenAccount,
        owner: owner.publicKey,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .rpc();
    
    console.log("Withdrew 200 tokens! Transaction:", withdrawTx);
    
    // Check final balances
    const finalVaultBalance = await getAccount(provider.connection, vaultTokenAccount);
    const finalOwnerBalance = await getAccount(provider.connection, ownerTokenAccount);
    
    console.log("Final vault balance:", finalVaultBalance.amount.toString());
    console.log("Final owner balance:", finalOwnerBalance.amount.toString());

    console.log("\n📊 Getting vault info...");
    
    // Get vault info
    const infoTx = await program.methods
      .getVaultInfo()
      .accounts({
        vaultAccount,
        vaultTokenAccount,
      })
      .rpc();
    
    console.log("Vault info transaction:", infoTx);

    console.log("\n✅ All operations completed successfully!");
    
  } catch (error) {
    console.error("❌ Error:", error);
  }
}

main()
  .then(() => {
    console.log("\n🎉 Script completed!");
    process.exit(0);
  })
  .catch((error) => {
    console.error("💥 Script failed:", error);
    process.exit(1);
  });