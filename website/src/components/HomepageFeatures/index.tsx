import type {ReactNode} from 'react';
import clsx from 'clsx';
import Heading from '@theme/Heading';
import styles from './styles.module.css';

type FeatureItem = {
  title: string;
  emoji: string;
  description: ReactNode;
};

const FeatureList: FeatureItem[] = [
  {
    title: 'Unified API',
    emoji: '🔒',
    description: (
      <>
        A single interface for Face ID, Touch ID, Fingerprint, and more — the
        same code on iOS and Android.
      </>
    ),
  },
  {
    title: 'Key Management',
    emoji: '🔑',
    description: (
      <>
        Create and manage cryptographic keys (EC256/RSA2048), stored in the
        Android Keystore and the iOS Keychain or Secure Enclave.
      </>
    ),
  },
  {
    title: 'Non-Biometric Signing',
    emoji: '🔏',
    description: (
      <>
        Keystore/Keychain-backed RSA/EC signing without prompts — a modern{' '}
        <code>react-native-rsa-native</code> alternative.
      </>
    ),
  },
  {
    title: 'Device Integrity',
    emoji: '🛡️',
    description: (
      <>
        Detect compromised devices (rooted/jailbroken) and runtime
        instrumentation (Frida/Xposed) for enhanced security.
      </>
    ),
  },
  {
    title: 'Biometric Change Detection',
    emoji: '🔔',
    description: (
      <>
        Get events for biometric enrollment changes when the app returns to
        the foreground.
      </>
    ),
  },
  {
    title: 'StrongBox Support',
    emoji: '🏗️',
    description: (
      <>
        Automatic use of Android StrongBox hardware security, with a fallback
        to the device's default Keystore.
      </>
    ),
  },
  {
    title: 'TypeScript',
    emoji: '🎯',
    description: (
      <>Full TypeScript support with detailed type definitions.</>
    ),
  },
  {
    title: 'New Architecture',
    emoji: '🔄',
    description: (
      <>Built as a TurboModule for React Native's new architecture.</>
    ),
  },
  {
    title: 'Expo Compatible',
    emoji: '🌟',
    description: (
      <>
        The library ships an Expo config plugin and runs in development
        builds, not in Expo Go.
      </>
    ),
  },
];

function Feature({title, emoji, description}: FeatureItem) {
  return (
    <div className={clsx('col col--4', styles.feature)}>
      <div className="text--center">
        <span className={styles.featureEmoji} role="img" aria-hidden="true">
          {emoji}
        </span>
      </div>
      <div className="text--center padding-horiz--md">
        <Heading as="h3">{title}</Heading>
        <p>{description}</p>
      </div>
    </div>
  );
}

export default function HomepageFeatures(): ReactNode {
  return (
    <section className={styles.features}>
      <div className="container">
        <div className="row">
          {FeatureList.map((props, idx) => (
            <Feature key={idx} {...props} />
          ))}
        </div>
      </div>
    </section>
  );
}
