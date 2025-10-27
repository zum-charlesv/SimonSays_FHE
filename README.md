# FHE-based Simon Says Memory Game

Dive into a nostalgic challenge with the FHE-based Simon Says Memory Game, where your recollection skills are put to the test! This interactive game utilizes **Zama's Fully Homomorphic Encryption technology** to create an engaging experience that prioritizes player privacy and security.

## The Challenge of Memory

In an era where data security is paramount, traditional gaming experiences often fail to protect player interactions and submissions. Players face the risk of their data being misused or incorrectly interpreted by servers, leading to unfair outcomes. The need for a solution that not only secures user data but also ensures fair gameplay is clear.

## FHE: The Game-Changer

Leveraging **Zama's Fully Homomorphic Encryption (FHE)**, our Simon Says game ensures that both the generated color sequences and player submissions remain encrypted throughout the gameplay. Using libraries like **Concrete**, **TFHE-rs**, and the **zama-fhe SDK**, we empower our game to perform homomorphic comparisons directly on encrypted data. This means your moves are not only private but also validated without ever exposing the underlying information to the server.

## Core Features

- **Encrypted Color Sequences**: The game generates a series of colors that are encrypted using FHE, ensuring the original sequence remains secure.
- **Secure Player Submissions**: Players also submit their responses in an encrypted format, preventing any unauthorized access to their inputs.
- **Fairness Guarantee**: Homomorphic comparison allows the server to validate player sequences against the generated sequence without decrypting them, ensuring a fair judgment.
- **Engaging Retro Theme**: Experience a vibrant and nostalgic game atmosphere reminiscent of classic electronic games, enhanced by a neon aesthetic.

## Technology Stack

Our project is crafted using the following technologies:

- **Zama FHE SDK** (for secure confidential computing)
- **Solidity** (for smart contract development)
- **Node.js** (for server operations)
- **Hardhat** (for Ethereum development)
- **HTML/CSS** (for front-end interface)

## Directory Structure

Here’s how our project is organized:

```
SimonSays_FHE/
├── contracts/
│   └── SimonSays_FHE.sol
├── src/
│   ├── index.js
│   └── gameLogic.js
├── public/
│   ├── index.html
│   └── styles.css
├── test/
│   └── game.test.js
├── package.json
└── README.md
```

## Installation Instructions

To set up the project, follow these steps:

1. Ensure that you have **Node.js** and **npm** installed on your machine.
2. Navigate to the project directory in your terminal.
3. Run the following command to install the necessary dependencies, including Zama's FHE libraries:

   ```bash
   npm install
   ```

**Important**: Do **not** use `git clone` or any URLs. Please ensure you manually download or set up the project.

## Build and Run Guide

After completing the installation, you can build and run the game using the following commands:

1. **Compile the smart contracts**:

   ```bash
   npx hardhat compile
   ```

2. **Run tests to ensure everything is functioning correctly**:

   ```bash
   npx hardhat test
   ```

3. **Start the development server**:

   ```bash
   npm run start
   ```

## Code Example

Here's an illustrative snippet showcasing how the game performs a homomorphic comparison:

```javascript
const { FHE, GameLogic } = require('./gameLogic');

async function playSimonSays(playerSequence) {
    const encryptedSequence = await FHE.encryptColorSequence(generateColorSequence());
    const encryptedPlayerInput = await FHE.encryptPlayerSequence(playerSequence);
    
    const isMatch = await FHE.compareSequences(encryptedPlayerInput, encryptedSequence);
    
    if (isMatch) {
        console.log("Correct! 🎉");
    } else {
        console.log("Try again! ❌");
    }
}
```

This function illustrates the crucial game logic where the player’s input is compared to the generated sequence using Zama’s FHE technology to ensure security and fairness.

## Acknowledgements

### Powered by Zama

We extend our heartfelt gratitude to the Zama team for their pioneering work in the field of Fully Homomorphic Encryption and for providing us with open-source tools that enable the creation of secure and confidential blockchain applications. Your efforts make it possible for us to revolutionize digital interactivity while safeguarding user privacy!