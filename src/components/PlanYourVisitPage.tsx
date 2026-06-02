import { useState, useRef } from 'react';
import { motion, useInView } from 'framer-motion';
import {
  MapPin, Clock, Shirt, Music, Coffee, Car, Users, Baby,
  ChevronDown, Star, Shield, Heart, ArrowRight, CheckCircle2
} from 'lucide-react';
import VIPGuestModal from './VIPGuestModal';

const fadeUp = {
  hidden: { opacity: 0, y: 50 },
  visible: (delay: number = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.6, ease: [0.33, 1, 0.68, 1], delay },
  }),
};

const slideLeft = {
  hidden: { opacity: 0, x: -30 },
  visible: (delay: number = 0) => ({
    opacity: 1,
    x: 0,
    transition: { duration: 0.5, ease: [0.33, 1, 0.68, 1], delay },
  }),
};

const staggerContainer = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.15 } },
};

const staggerContainerX = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.1 } },
};

interface PlanYourVisitPageProps {
  locationId?: string;
  churchSlug?: string;
}

const SERVICE_TIMES = [
  { time: '9:00 AM', label: 'Morning Service', note: 'Quieter atmosphere, great for young families' },
  { time: '11:00 AM', label: 'Main Service', note: 'Full worship experience, most attended' },
];

const WHAT_TO_EXPECT = [
  {
    icon: Clock,
    title: 'Service Length',
    description: 'About 60–70 minutes of worship, teaching, and community.',
    accent: '#86efac',
  },
  {
    icon: Shirt,
    title: 'Dress Code',
    description: 'Come as you are — jeans, casual, or dressed up. All are welcome.',
    accent: '#fdba74',
  },
  {
    icon: Music,
    title: 'Worship Style',
    description: 'Contemporary worship music with a live band and passionate singing.',
    accent: '#ff5d73',
  },
  {
    icon: Coffee,
    title: 'Free Coffee',
    description: 'Enjoy complimentary coffee and refreshments before the service.',
    accent: '#86efac',
  },
];

const VIP_BENEFITS = [
  { icon: Car, text: 'Reserved VIP Parking — closest to the entrance' },
  { icon: Users, text: 'Personal greeter to welcome your family' },
  { icon: MapPin, text: 'Guided facility tour before the service' },
  { icon: Star, text: 'Priority check-in for kids ministry' },
  { icon: Shield, text: 'Welcome gift bag for first-time guests' },
  { icon: Heart, text: 'Follow-up from our pastoral care team' },
];

const FAQS = [
  {
    q: 'Where do I park?',
    a: 'We have a large parking lot with plenty of free spaces. VIP guests get reserved spots closest to the main entrance — just look for the orange cones!',
  },
  {
    q: 'What happens with my kids?',
    a: 'We have an incredible kids ministry for ages birth through 5th grade. Our team is background-checked and trained to give your children an amazing experience while you enjoy the service.',
  },
  {
    q: 'Do I need to bring anything?',
    a: 'Just yourself! We provide everything you need. If you\'d like to follow along with the message, you can download the YouVersion Bible app.',
  },
  {
    q: 'Will I be put on the spot?',
    a: 'Absolutely not. We won\'t ask you to stand up, introduce yourself, or put money in an offering plate. You can simply show up and experience the service.',
  },
  {
    q: 'What if I have questions before I visit?',
    a: 'You can reach us at info@honorchurch.biz or call (623) 555-0100. We\'d love to answer any questions and help you feel prepared.',
  },
];

function FAQItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border border-[#d1dae6] rounded-2xl overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between p-5 text-left bg-white hover:bg-[#f8fafc] transition-colors"
      >
        <span className="font-semibold text-[#0f172a] pr-4">{q}</span>
        <motion.div animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.2 }}>
          <ChevronDown className="w-5 h-5 text-[#4a4949] flex-shrink-0" />
        </motion.div>
      </button>
      <motion.div
        initial={false}
        animate={{ height: open ? 'auto' : 0, opacity: open ? 1 : 0 }}
        transition={{ duration: 0.25, ease: 'easeInOut' }}
        className="overflow-hidden"
      >
        <p className="px-5 pb-5 text-[#4a4949] text-sm leading-relaxed">{a}</p>
      </motion.div>
    </div>
  );
}

export default function PlanYourVisitPage({ locationId, churchSlug }: PlanYourVisitPageProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);

  const expectRef = useRef<HTMLDivElement>(null);
  const expectInView = useInView(expectRef, { once: true, margin: '-10% 0px' });

  const benefitsRef = useRef<HTMLDivElement>(null);
  const benefitsInView = useInView(benefitsRef, { once: true, margin: '-10% 0px' });

  return (
    <div className="min-h-screen bg-white">
      {/* ── Hero Section ───────────────────────────────────────────────── */}
      <section className="relative bg-[#0f172a] overflow-hidden">
        {/* Background pattern */}
        <div className="absolute inset-0 opacity-5">
          <div className="absolute top-20 left-10 w-72 h-72 rounded-full bg-[#86efac] blur-3xl" />
          <div className="absolute bottom-10 right-10 w-96 h-96 rounded-full bg-[#fdba74] blur-3xl" />
        </div>

        <div className="relative max-w-6xl mx-auto px-6 py-24 lg:py-32">
          <div className="max-w-3xl">
            <motion.div
              variants={fadeUp}
              initial="hidden"
              animate="visible"
              custom={0.2}
            >
              <span className="inline-flex items-center bg-[#86efac] text-[#0f172a] rounded-full px-4 py-1.5 text-sm font-semibold mb-6">
                <Star className="w-4 h-4 mr-2" />
                VIP Guest Experience
              </span>
              <h1 className="text-5xl lg:text-7xl font-black text-white leading-tight mb-6">
                We've Been
                <br />
                <span className="text-[#86efac]">Expecting You.</span>
              </h1>
            </motion.div>
            <motion.p
              className="text-xl text-white/70 leading-relaxed mb-10 max-w-xl"
              variants={fadeUp}
              initial="hidden"
              animate="visible"
              custom={0.5}
            >
              Your first visit to Honor Church is the red-carpet experience you deserve.
              Register below and we'll have everything ready — from parking to kids check-in.
            </motion.p>
            <motion.div
              className="flex flex-col sm:flex-row gap-4"
              variants={fadeUp}
              initial="hidden"
              animate="visible"
              custom={0.8}
            >
              <button
                onClick={() => setIsModalOpen(true)}
                className="inline-flex items-center justify-center bg-[#86efac] text-[#0f172a] font-bold rounded-full px-10 py-4 text-lg hover:bg-[#9ef2bd] transition-all duration-200 hover:scale-105 shadow-lg shadow-[#86efac]/30"
              >
                Register as VIP Guest
                <ArrowRight className="ml-2 w-5 h-5" />
              </button>
              <a
                href="https://maps.google.com/?q=Honor+Church+Buckeye+AZ"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center border-2 border-white/30 text-white font-semibold rounded-full px-10 py-4 text-lg hover:border-white hover:bg-white/10 transition-all duration-200"
              >
                <MapPin className="mr-2 w-5 h-5" />
                Get Directions
              </a>
            </motion.div>
          </div>
        </div>

        {/* Service times strip */}
        <div className="relative border-t border-white/10 bg-white/5 backdrop-blur-sm">
          <div className="max-w-6xl mx-auto px-6 py-5 flex flex-wrap gap-6 items-center">
            <span className="text-white/50 text-sm font-medium uppercase tracking-wider">Sunday Services</span>
            {SERVICE_TIMES.map((s) => (
              <div key={s.time} className="flex items-center gap-3">
                <div className="w-2 h-2 rounded-full bg-[#86efac]" />
                <div>
                  <span className="text-white font-bold">{s.time}</span>
                  <span className="text-white/50 text-sm ml-2">{s.label}</span>
                </div>
              </div>
            ))}
            <div className="flex items-center gap-2 ml-auto">
              <MapPin className="w-4 h-4 text-[#fdba74]" />
              <span className="text-white/70 text-sm">Buckeye, AZ</span>
            </div>
          </div>
        </div>
      </section>

      {/* ── What to Expect ─────────────────────────────────────────────── */}
      <section className="max-w-6xl mx-auto px-6 py-20">
        <div className="text-center mb-14">
          <h2 className="text-4xl font-black text-[#0f172a] mb-4">What to Expect</h2>
          <p className="text-[#4a4949] text-lg max-w-xl mx-auto">
            No surprises — just a genuine, welcoming experience for you and your family.
          </p>
        </div>
        <motion.div
          ref={expectRef}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6"
          variants={staggerContainer}
          initial="hidden"
          animate={expectInView ? 'visible' : 'hidden'}
        >
          {WHAT_TO_EXPECT.map((item) => (
            <motion.div
              key={item.title}
              className="bg-white border border-[#d1dae6] rounded-2xl p-6 hover:shadow-lg transition-shadow duration-300"
              variants={fadeUp}
              custom={0}
            >
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center mb-4"
                style={{ backgroundColor: item.accent }}
              >
                <item.icon className="w-6 h-6 text-[#0f172a]" />
              </div>
              <h3 className="font-bold text-[#0f172a] mb-2">{item.title}</h3>
              <p className="text-[#4a4949] text-sm leading-relaxed">{item.description}</p>
            </motion.div>
          ))}
        </motion.div>
      </section>

      {/* ── VIP Benefits ───────────────────────────────────────────────── */}
      <section className="bg-[#0f172a]">
        <div className="max-w-6xl mx-auto px-6 py-20">
          <div className="grid lg:grid-cols-2 gap-16 items-center">
            <div>
              <span className="inline-flex items-center bg-[#fdba74] text-[#0f172a] rounded-full px-4 py-1.5 text-sm font-semibold mb-6">
                <Star className="w-4 h-4 mr-2" />
                The Red Carpet Treatment
              </span>
              <h2 className="text-4xl font-black text-white mb-6">
                Get the VIP
                <br />
                <span className="text-[#fdba74]">Guest Experience</span>
              </h2>
              <p className="text-white/70 text-lg leading-relaxed mb-8">
                When you register as a VIP guest, our team prepares everything in advance
                so your first visit feels effortless and personal.
              </p>
              <button
                onClick={() => setIsModalOpen(true)}
                className="inline-flex items-center bg-[#fdba74] text-[#0f172a] font-bold rounded-full px-8 py-4 hover:bg-[#fdc88e] transition-all duration-200 hover:scale-105"
              >
                Register Now — It's Free
                <ArrowRight className="ml-2 w-5 h-5" />
              </button>
            </div>
            <motion.div
              ref={benefitsRef}
              className="space-y-4"
              variants={staggerContainerX}
              initial="hidden"
              animate={benefitsInView ? 'visible' : 'hidden'}
            >
              {VIP_BENEFITS.map((benefit, i) => (
                <motion.div
                  key={i}
                  className="flex items-center gap-4 bg-white/5 border border-white/10 rounded-2xl px-5 py-4 hover:bg-white/10 transition-colors"
                  variants={slideLeft}
                  custom={0}
                >
                  <div className="w-10 h-10 rounded-xl bg-[#86efac] flex items-center justify-center flex-shrink-0">
                    <benefit.icon className="w-5 h-5 text-[#0f172a]" />
                  </div>
                  <span className="text-white font-medium">{benefit.text}</span>
                  <CheckCircle2 className="w-5 h-5 text-[#86efac] ml-auto flex-shrink-0" />
                </motion.div>
              ))}
            </motion.div>
          </div>
        </div>
      </section>

      {/* ── Kids Ministry ──────────────────────────────────────────────── */}
      <section className="max-w-6xl mx-auto px-6 py-20">
        <div className="bg-[#f8fafc] border border-[#d1dae6] rounded-3xl p-10 lg:p-14">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div>
              <div className="w-14 h-14 rounded-2xl bg-[#86efac] flex items-center justify-center mb-6">
                <Baby className="w-7 h-7 text-[#0f172a]" />
              </div>
              <h2 className="text-3xl font-black text-[#0f172a] mb-4">
                World-Class Kids Ministry
              </h2>
              <p className="text-[#4a4949] leading-relaxed mb-6">
                While you experience the service, your kids will be in the best hands.
                Our Honor Kids program is designed to make faith fun, engaging, and age-appropriate.
              </p>
              <div className="space-y-3">
                {[
                  'Nursery — Birth to 23 months',
                  'Preschool — Ages 2–4',
                  'Elementary — Kindergarten through 5th Grade',
                  'Middle School — 6th through 8th Grade',
                  'High School — 9th through 12th Grade',
                ].map((group) => (
                  <div key={group} className="flex items-center gap-3">
                    <div className="w-2 h-2 rounded-full bg-[#86efac] flex-shrink-0" />
                    <span className="text-[#0f172a] text-sm font-medium">{group}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="bg-[#0f172a] rounded-2xl p-8 text-white">
              <h3 className="text-xl font-bold mb-4">Safety First</h3>
              <p className="text-white/70 text-sm leading-relaxed mb-6">
                Every volunteer and staff member has passed a thorough background check.
                We use a secure check-in/check-out system to ensure your child's safety.
              </p>
              <div className="space-y-3">
                {[
                  'Background-checked volunteers',
                  'Secure check-in system',
                  'Allergy-aware environment',
                  'Trained first-aid staff',
                ].map((item) => (
                  <div key={item} className="flex items-center gap-3">
                    <Shield className="w-4 h-4 text-[#86efac] flex-shrink-0" />
                    <span className="text-white/80 text-sm">{item}</span>
                  </div>
                ))}
              </div>
              <button
                onClick={() => setIsModalOpen(true)}
                className="mt-8 w-full bg-[#86efac] text-[#0f172a] font-bold rounded-full py-3 hover:bg-[#9ef2bd] transition-colors"
              >
                Register Your Kids
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ── FAQ ────────────────────────────────────────────────────────── */}
      <section className="bg-[#f8fafc] border-t border-[#d1dae6]">
        <div className="max-w-3xl mx-auto px-6 py-20">
          <div className="text-center mb-12">
            <h2 className="text-4xl font-black text-[#0f172a] mb-4">Common Questions</h2>
            <p className="text-[#4a4949]">Everything you need to know before you arrive.</p>
          </div>
          <div className="space-y-3">
            {FAQS.map((faq) => (
              <FAQItem key={faq.q} q={faq.q} a={faq.a} />
            ))}
          </div>
        </div>
      </section>

      {/* ── Bottom CTA ─────────────────────────────────────────────────── */}
      <section className="bg-[#0f172a]">
        <div className="max-w-4xl mx-auto px-6 py-20 text-center">
          <h2 className="text-4xl font-black text-white mb-4">
            Ready to Experience Honor Church?
          </h2>
          <p className="text-white/70 text-lg mb-10 max-w-xl mx-auto">
            Take 3 minutes to register and we'll have everything ready for your arrival.
            No commitment, no pressure — just a warm welcome.
          </p>
          <button
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center bg-[#86efac] text-[#0f172a] font-bold rounded-full px-12 py-5 text-xl hover:bg-[#9ef2bd] transition-all duration-200 hover:scale-105 shadow-xl shadow-[#86efac]/20"
          >
            Register as VIP Guest
            <ArrowRight className="ml-3 w-6 h-6" />
          </button>
          <p className="text-white/40 text-sm mt-4">Free · Takes about 3 minutes · No spam</p>
        </div>
      </section>

      {/* ── VIP Modal ──────────────────────────────────────────────────── */}
      <VIPGuestModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        locationId={locationId}
        churchSlug={churchSlug}
      />
    </div>
  );
}
