export type HexColor = `#${string}`;

export interface TenantConfig {
  churchName: string;
  websiteUrl: string;
  brandColors: {
    primary: HexColor;
    secondary: HexColor;
  };
  socialLinks: {
    facebook?: string;
    instagram?: string;
    youtube?: string;
    x?: string;
    tiktok?: string;
  };
  coreMinistryNames: readonly [string, ...string[]];
  organization: {
    description: string;
    contactEmail: string;
    contactPhone: string;
    openingHours: readonly string[];
    address: {
      streetAddress: string;
      addressLocality: string;
      addressRegion: string;
      postalCode: string;
      addressCountry: string;
    };
    geo: {
      latitude: string;
      longitude: string;
    };
  };
}

const tenantConfig = {
  churchName: 'Honor Church',
  websiteUrl: 'https://honorchurch.org',
  brandColors: {
    primary: '#E19422',
    secondary: '#8E8E8E',
  },
  socialLinks: {
    facebook: 'https://www.facebook.com/honorchurch',
    instagram: 'https://www.instagram.com/honorchurch',
    youtube: 'https://www.youtube.com/@honorchurch',
  },
  coreMinistryNames: [
    'Kids Ministry',
    'Student Ministry',
    'Young Adults',
    'Worship',
    'Outreach',
  ],
  organization: {
    description:
      'Honor Church is a Spirit-filled church committed to worship, discipleship, and community impact.',
    contactEmail: 'hello@honorchurch.biz',
    contactPhone: '+12146934183',
    openingHours: ['Su 10:00-11:30'],
    address: {
      streetAddress: '5300 Main St',
      addressLocality: 'Rowlett',
      addressRegion: 'TX',
      postalCode: '75088',
      addressCountry: 'US',
    },
    geo: {
      latitude: '32.9029',
      longitude: '-96.5638',
    },
  },
} satisfies TenantConfig;

export default tenantConfig;
