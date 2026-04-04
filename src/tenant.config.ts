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
  churchName: 'Axon Church',
  websiteUrl: 'https://axonchurch.com',
  brandColors: {
    primary: '#0F172A',
    secondary: '#A5F3C7',
  },
  socialLinks: {
    facebook: 'https://www.facebook.com/axonchurch',
    instagram: 'https://www.instagram.com/axonchurch',
    youtube: 'https://www.youtube.com/@axonchurch',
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
      'Axon Church is a Spirit-filled church committed to worship, discipleship, and community impact.',
    contactEmail: 'hello@axonchurch.com',
    contactPhone: '+16235550100',
    openingHours: ['Su 09:00-13:00'],
    address: {
      streetAddress: '7589 Miller Rd',
      addressLocality: 'Buckeye',
      addressRegion: 'AZ',
      postalCode: '85326',
      addressCountry: 'US',
    },
    geo: {
      latitude: '33.4373',
      longitude: '-112.5833',
    },
  },
} satisfies TenantConfig;

export default tenantConfig;
