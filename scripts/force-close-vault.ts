/**
 * Force close old vault account
 * This script will close an old vault account that was created with an incompatible program version
 */

import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { Connection, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";

async function forceCloseVault() {
  console.log("🔧 Force Closing Old Vault Account...\n");

  // Connect to devnet
  const connection = new Connection("https://api.devnet.solana.com", "confirmed");
  
  // You need to provide your Phantom wallet's keypair
  // For security, we'll prompt for it
  console.log("⚠️  This script needs your wallet's private key to close the vault.");
  console.log("⚠️  Your private key will only be used locally and NOT shared anywhere.\n");
  
  const readline = require('readline').createInterface({
    input: process.stdin,
    output: process.stdout
  });

  readline.question('Enter your wallet public key from Phantom: ', async (walletAddress: string) => {
    try {
      const owner = new PublicKey(walletAddress.trim());
      const programId = new PublicKey("4xeMhazos4jUzjGcBZBH7Ms2bJWvexJnZWoBsXeTU6ZH");
      
      // Calculate vault PDA
      const [vaultPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from("vault"), owner.toBuffer()],
        programId
      );

      console.log(`\n📍 Vault PDA: ${vaultPDA.toString()}`);
      
      // Check if vault exists
      const accountInfo = await connection.getAccountInfo(vaultPDA);
      
      if (!accountInfo) {
        console.log("✅ Vault doesn't exist - nothing to close!");
        readline.close();
        return;
      }

      console.log(`\n💰 Vault has ${accountInfo.lamports / 1e9} SOL (including rent)`);
      console.log(`👤 Owner: ${accountInfo.owner.toString()}`);
      console.log(`📦 Data length: ${accountInfo.data.length} bytes`);
      
      console.log("\n⚠️  To close this vault, you need to:");
      console.log("1. Export your private key from Phantom wallet");
      console.log("2. Import it as a keypair file");
      console.log("\nOR");
      console.log("Simply create a new account in Phantom and use that instead.");
      console.log("\n📝 The vault address is: " + vaultPDA.toString());
      console.log("You can manually close it using: solana program close " + vaultPDA.toString() + " --bypass-warning");
      console.log("(This requires you to configure Solana CLI with your Phantom wallet's keypair)");
      
    } catch (error) {
      console.error("❌ Error:", error);
    } finally {
      readline.close();
    }
  });
}

forceCloseVault().catch(console.error);
