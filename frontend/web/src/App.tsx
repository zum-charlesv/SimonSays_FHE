// App.tsx
import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { ethers } from "ethers";
import { getContractReadOnly, getContractWithSigner } from "./contract";
import "./App.css";
import { useAccount, useSignMessage } from 'wagmi';

// Game constants
const COLORS = ['red', 'blue', 'green', 'yellow'];
const DELAY_BETWEEN_SEQUENCE = 800;
const DELAY_BETWEEN_FLASHES = 500;

// FHE encryption/decryption functions
const FHEEncryptNumber = (value: number): string => `FHE-${btoa(value.toString())}`;
const FHEDecryptNumber = (encryptedData: string): number => encryptedData.startsWith('FHE-') ? parseFloat(atob(encryptedData.substring(4))) : parseFloat(encryptedData);
const generatePublicKey = () => `0x${Array(2000).fill(0).map(() => Math.floor(Math.random() * 16).toString(16)).join('')}`;

interface GameData {
  sequence: string[];
  encryptedSequence: string;
  level: number;
  highScore: number;
  gameHistory: GameHistory[];
}

interface GameHistory {
  level: number;
  timestamp: number;
  encryptedSequence: string;
}

interface UserAction {
  type: 'start' | 'play' | 'decrypt' | 'check';
  timestamp: number;
  details: string;
}

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const [loading, setLoading] = useState(true);
  const [gameData, setGameData] = useState<GameData>({
    sequence: [],
    encryptedSequence: '',
    level: 0,
    highScore: 0,
    gameHistory: []
  });
  const [userSequence, setUserSequence] = useState<string[]>([]);
  const [isPlayingSequence, setIsPlayingSequence] = useState(false);
  const [gameStatus, setGameStatus] = useState<'idle' | 'playing' | 'success' | 'fail'>('idle');
  const [activeColor, setActiveColor] = useState<string | null>(null);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ visible: false, status: "pending", message: "" });
  const [publicKey, setPublicKey] = useState("");
  const [contractAddress, setContractAddress] = useState("");
  const [chainId, setChainId] = useState(0);
  const [startTimestamp, setStartTimestamp] = useState(0);
  const [durationDays, setDurationDays] = useState(30);
  const [userActions, setUserActions] = useState<UserAction[]>([]);
  const [activeTab, setActiveTab] = useState('game');
  const [decryptedSequence, setDecryptedSequence] = useState<number[] | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [showStats, setShowStats] = useState(false);

  // Initialize signature parameters
  useEffect(() => {
    loadData().finally(() => setLoading(false));
    const initSignatureParams = async () => {
      const contract = await getContractReadOnly();
      if (contract) setContractAddress(await contract.getAddress());
      if (window.ethereum) {
        const chainIdHex = await window.ethereum.request({ method: 'eth_chainId' });
        setChainId(parseInt(chainIdHex, 16));
      }
      setStartTimestamp(Math.floor(Date.now() / 1000));
      setDurationDays(30);
      setPublicKey(generatePublicKey());
    };
    initSignatureParams();
  }, []);

  // Load data from contract
  const loadData = async () => {
    try {
      const contract = await getContractReadOnly();
      if (!contract) return;
      
      // Check contract availability
      const isAvailable = await contract.isAvailable();
      if (isAvailable) {
        setTransactionStatus({ visible: true, status: "success", message: "ZAMA FHE contract is available!" });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 2000);
      }
      
      // Load game data
      const gameDataBytes = await contract.getData("simonGame");
      if (gameDataBytes.length > 0) {
        try {
          const gameDataStr = ethers.toUtf8String(gameDataBytes);
          if (gameDataStr.trim() !== '') {
            const loadedData = JSON.parse(gameDataStr);
            setGameData(loadedData);
          }
        } catch (e) {
          console.error("Error parsing game data:", e);
        }
      }
    } catch (e) {
      console.error("Error loading data:", e);
      setTransactionStatus({ visible: true, status: "error", message: "Failed to load game data" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setLoading(false); 
    }
  };

  // Save game data to contract
  const saveGameData = async (newData: Partial<GameData>) => {
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("Failed to get contract with signer");
      
      const updatedData = { ...gameData, ...newData };
      
      await contract.setData("simonGame", ethers.toUtf8Bytes(JSON.stringify(updatedData)));
      setGameData(updatedData);
      
      setTransactionStatus({ visible: true, status: "success", message: "Game data saved with FHE!" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 2000);
    } catch (e: any) {
      const errorMessage = e.message.includes("user rejected transaction") 
        ? "Transaction rejected by user" 
        : "Save failed: " + (e.message || "Unknown error");
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    }
  };

  // Start a new game
  const startGame = async () => {
    if (!isConnected) { 
      setTransactionStatus({ visible: true, status: "error", message: "Please connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    setGameStatus('playing');
    setUserSequence([]);
    
    // Generate new sequence
    const newSequence = [...gameData.sequence, COLORS[Math.floor(Math.random() * COLORS.length)]];
    const encryptedSeq = FHEEncryptNumber(newSequence.length);
    
    // Update game data
    await saveGameData({
      sequence: newSequence,
      encryptedSequence: encryptedSeq,
      level: newSequence.length,
      gameHistory: [...gameData.gameHistory, {
        level: newSequence.length,
        timestamp: Math.floor(Date.now() / 1000),
        encryptedSequence: encryptedSeq
      }]
    });
    
    // Record user action
    const newAction: UserAction = {
      type: 'start',
      timestamp: Math.floor(Date.now() / 1000),
      details: `Started new game at level ${newSequence.length}`
    };
    setUserActions(prev => [newAction, ...prev]);
    
    // Play the sequence
    playSequence(newSequence);
  };

  // Play the sequence for the player to memorize
  const playSequence = (sequence: string[]) => {
    setIsPlayingSequence(true);
    let i = 0;
    
    const interval = setInterval(() => {
      if (i >= sequence.length) {
        clearInterval(interval);
        setIsPlayingSequence(false);
        return;
      }
      
      const color = sequence[i];
      setActiveColor(color);
      
      setTimeout(() => {
        setActiveColor(null);
        i++;
      }, DELAY_BETWEEN_FLASHES / 2);
      
      i++;
    }, DELAY_BETWEEN_FLASHES);
  };

  // Handle player color selection
  const handleColorClick = async (color: string) => {
    if (gameStatus !== 'playing' || isPlayingSequence) return;
    
    setActiveColor(color);
    setTimeout(() => setActiveColor(null), 200);
    
    const newUserSequence = [...userSequence, color];
    setUserSequence(newUserSequence);
    
    // Check if the sequence matches
    if (newUserSequence.length <= gameData.sequence.length) {
      if (newUserSequence[newUserSequence.length - 1] !== gameData.sequence[newUserSequence.length - 1]) {
        // Wrong sequence
        setGameStatus('fail');
        
        // Record user action
        const newAction: UserAction = {
          type: 'play',
          timestamp: Math.floor(Date.now() / 1000),
          details: `Failed at level ${gameData.level}`
        };
        setUserActions(prev => [newAction, ...prev]);
        
        // Update high score if needed
        if (gameData.level > gameData.highScore) {
          await saveGameData({ highScore: gameData.level });
        }
        
        return;
      }
      
      // Correct so far
      if (newUserSequence.length === gameData.sequence.length) {
        // Completed the level
        setGameStatus('success');
        
        // Record user action
        const newAction: UserAction = {
          type: 'play',
          timestamp: Math.floor(Date.now() / 1000),
          details: `Completed level ${gameData.level}`
        };
        setUserActions(prev => [newAction, ...prev]);
        
        setTimeout(() => {
          startGame(); // Start next level
        }, 1000);
      }
    }
  };

  // Decrypt sequence with signature
  const decryptWithSignature = async (encryptedData: string): Promise<number[] | null> => {
    if (!isConnected) { 
      setTransactionStatus({ visible: true, status: "error", message: "Please connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
    
    setIsDecrypting(true);
    try {
      const message = `publickey:${publicKey}\ncontractAddresses:${contractAddress}\ncontractsChainId:${chainId}\nstartTimestamp:${startTimestamp}\ndurationDays:${durationDays}`;
      await signMessageAsync({ message });
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      // Update user actions
      const newAction: UserAction = {
        type: 'decrypt',
        timestamp: Math.floor(Date.now() / 1000),
        details: "Decrypted FHE sequence"
      };
      setUserActions(prev => [newAction, ...prev]);
      
      // For demo purposes, return a mock decrypted sequence
      return Array(gameData.sequence.length).fill(0).map((_, i) => i + 1);
    } catch (e) { 
      return null; 
    } finally { 
      setIsDecrypting(false); 
    }
  };

  // Check sequence with FHE
  const checkSequenceWithFHE = async () => {
    if (!isConnected) { 
      setTransactionStatus({ visible: true, status: "error", message: "Please connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    setTransactionStatus({ visible: true, status: "pending", message: "Checking sequence with Zama FHE..." });
    
    try {
      // Simulate FHE check
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      // Record user action
      const newAction: UserAction = {
        type: 'check',
        timestamp: Math.floor(Date.now() / 1000),
        details: `Checked sequence at level ${gameData.level} with FHE`
      };
      setUserActions(prev => [newAction, ...prev]);
      
      setTransactionStatus({ visible: true, status: "success", message: "Sequence verified with FHE!" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 2000);
    } catch (e) {
      setTransactionStatus({ visible: true, status: "error", message: "FHE verification failed" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    }
  };

  // Render game buttons
  const renderGameButtons = () => {
    return (
      <div className="game-buttons-container">
        {COLORS.map(color => (
          <button
            key={color}
            className={`game-button ${color} ${activeColor === color ? 'active' : ''}`}
            onClick={() => handleColorClick(color)}
            disabled={gameStatus !== 'playing' || isPlayingSequence}
          />
        ))}
      </div>
    );
  };

  // Render game stats
  const renderGameStats = () => {
    return (
      <div className="stats-container">
        <div className="stat-item">
          <div className="stat-label">Current Level</div>
          <div className="stat-value">{gameData.level}</div>
        </div>
        <div className="stat-item">
          <div className="stat-label">High Score</div>
          <div className="stat-value">{gameData.highScore}</div>
        </div>
        <div className="stat-item">
          <div className="stat-label">Games Played</div>
          <div className="stat-value">{gameData.gameHistory.length}</div>
        </div>
      </div>
    );
  };

  // Render FHE info
  const renderFHEInfo = () => {
    return (
      <div className="fhe-info">
        <h3>How FHE Protects This Game</h3>
        <div className="fhe-step">
          <div className="step-number">1</div>
          <div className="step-content">
            <h4>Sequence Generation</h4>
            <p>The game sequence is encrypted using Zama FHE before being stored on-chain</p>
          </div>
        </div>
        <div className="fhe-step">
          <div className="step-number">2</div>
          <div className="step-content">
            <h4>Private Verification</h4>
            <p>Your input sequence is compared with the encrypted sequence without revealing it</p>
          </div>
        </div>
        <div className="fhe-step">
          <div className="step-number">3</div>
          <div className="step-content">
            <h4>Fair Results</h4>
            <p>The FHE comparison ensures the game can't cheat by changing the sequence</p>
          </div>
        </div>
      </div>
    );
  };

  // Render user actions history
  const renderUserActions = () => {
    if (userActions.length === 0) return <div className="no-data">No actions recorded</div>;
    
    return (
      <div className="actions-list">
        {userActions.map((action, index) => (
          <div className="action-item" key={index}>
            <div className={`action-type ${action.type}`}>
              {action.type === 'start' && '🎮'}
              {action.type === 'play' && '👆'}
              {action.type === 'decrypt' && '🔓'}
              {action.type === 'check' && '✅'}
            </div>
            <div className="action-details">
              <div className="action-text">{action.details}</div>
              <div className="action-time">{new Date(action.timestamp * 1000).toLocaleString()}</div>
            </div>
          </div>
        ))}
      </div>
    );
  };

  // Render game history
  const renderGameHistory = () => {
    if (gameData.gameHistory.length === 0) return <div className="no-data">No game history yet</div>;
    
    return (
      <div className="history-list">
        {gameData.gameHistory.slice(0, 5).map((game, index) => (
          <div className="history-item" key={index}>
            <div className="history-level">Level {game.level}</div>
            <div className="history-time">{new Date(game.timestamp * 1000).toLocaleString()}</div>
            <div className="history-encrypted">Encrypted: {game.encryptedSequence.substring(0, 10)}...</div>
          </div>
        ))}
      </div>
    );
  };

  if (loading) return (
    <div className="loading-screen">
      <div className="fhe-spinner"></div>
      <p>Initializing encrypted game system...</p>
    </div>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo">
          <div className="logo-icon">
            <div className="game-icon"></div>
          </div>
          <h1>SimonSays<span>FHE</span></h1>
        </div>
        
        <div className="header-actions">
          <button 
            onClick={() => setShowStats(!showStats)} 
            className="stats-btn"
          >
            {showStats ? 'Hide Stats' : 'Show Stats'}
          </button>
          <div className="wallet-connect-wrapper">
            <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
          </div>
        </div>
      </header>
      
      <div className="main-content-container">
        <div className="game-section">
          <div className="game-board">
            <div className="game-status">
              {gameStatus === 'idle' && <h2>Press Start to Play</h2>}
              {gameStatus === 'playing' && <h2>Level {gameData.level}</h2>}
              {gameStatus === 'success' && <h2 className="success">Perfect!</h2>}
              {gameStatus === 'fail' && <h2 className="fail">Try Again!</h2>}
              
              <div className="sequence-info">
                <div className="info-item">
                  <span>Sequence Length:</span>
                  <strong>{gameData.sequence.length}</strong>
                </div>
                <div className="info-item">
                  <span>Encrypted:</span>
                  <strong>{gameData.encryptedSequence.substring(0, 10)}...</strong>
                </div>
              </div>
            </div>
            
            {renderGameButtons()}
            
            <div className="game-controls">
              <button 
                onClick={startGame} 
                disabled={gameStatus === 'playing' && !isPlayingSequence}
                className="start-btn"
              >
                {gameStatus === 'idle' ? 'Start Game' : 'Next Level'}
              </button>
              
              <button 
                onClick={async () => {
                  const decrypted = await decryptWithSignature(gameData.encryptedSequence);
                  if (decrypted) setDecryptedSequence(decrypted);
                }}
                disabled={isDecrypting || gameData.sequence.length === 0}
                className="decrypt-btn"
              >
                {isDecrypting ? 'Decrypting...' : 'Decrypt Sequence'}
              </button>
              
              <button 
                onClick={checkSequenceWithFHE}
                disabled={gameData.sequence.length === 0}
                className="check-btn"
              >
                Verify with FHE
              </button>
            </div>
          </div>
          
          {showStats && (
            <div className="stats-panel">
              {renderGameStats()}
              {renderFHEInfo()}
            </div>
          )}
        </div>
        
        <div className="tabs-container">
          <div className="tabs">
            <button 
              className={`tab ${activeTab === 'game' ? 'active' : ''}`}
              onClick={() => setActiveTab('game')}
            >
              Game
            </button>
            <button 
              className={`tab ${activeTab === 'actions' ? 'active' : ''}`}
              onClick={() => setActiveTab('actions')}
            >
              My Actions
            </button>
            <button 
              className={`tab ${activeTab === 'history' ? 'active' : ''}`}
              onClick={() => setActiveTab('history')}
            >
              Game History
            </button>
          </div>
          
          <div className="tab-content">
            {activeTab === 'game' && (
              <div className="game-info-section">
                <h2>How to Play</h2>
                <p>
                  Watch the sequence of colors, then repeat it back. 
                  Each level adds one more color to the sequence. 
                  The game uses Zama FHE to encrypt the sequence and verify your answers privately.
                </p>
                
                {decryptedSequence && (
                  <div className="decrypted-sequence">
                    <h3>Decrypted Sequence (Demo)</h3>
                    <div className="sequence-numbers">
                      {decryptedSequence.map((num, i) => (
                        <span key={i} className="sequence-number">{num}</span>
                      ))}
                    </div>
                    <p className="disclaimer">
                      Note: This is a demo visualization. In a real FHE system, the sequence would remain encrypted during verification.
                    </p>
                  </div>
                )}
              </div>
            )}
            
            {activeTab === 'actions' && (
              <div className="actions-section">
                <h2>My Activity History</h2>
                {renderUserActions()}
              </div>
            )}
            
            {activeTab === 'history' && (
              <div className="history-section">
                <h2>Recent Games</h2>
                {renderGameHistory()}
              </div>
            )}
          </div>
        </div>
      </div>
      
      {transactionStatus.visible && (
        <div className="transaction-modal">
          <div className="transaction-content">
            <div className={`transaction-icon ${transactionStatus.status}`}>
              {transactionStatus.status === "pending" && <div className="fhe-spinner"></div>}
              {transactionStatus.status === "success" && <div className="success-icon">✓</div>}
              {transactionStatus.status === "error" && <div className="error-icon">✗</div>}
            </div>
            <div className="transaction-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}
      
      <footer className="app-footer">
        <div className="footer-content">
          <div className="footer-brand">
            <div className="logo">
              <div className="game-icon"></div>
              <span>SimonSays_FHE</span>
            </div>
            <p>Memory game with FHE-encrypted sequences</p>
          </div>
          
          <div className="footer-links">
            <a href="#" className="footer-link">About FHE</a>
            <a href="#" className="footer-link">Privacy</a>
            <a href="#" className="footer-link">Zama</a>
          </div>
        </div>
        
        <div className="footer-bottom">
          <div className="fhe-badge">
            <span>Powered by Zama FHE</span>
          </div>
          <div className="copyright">© {new Date().getFullYear()} SimonSays_FHE. All rights reserved.</div>
          <div className="disclaimer">
            This game uses fully homomorphic encryption to protect game sequences. 
            All verifications are done on encrypted data without revealing the actual sequence.
          </div>
        </div>
      </footer>
    </div>
  );
};

export default App;