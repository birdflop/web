import { component$ } from '@qwik.dev/core';

import { Anchor, Hoverable } from '@luminescent/ui-qwik';
import { generateHead } from '~/root';
import CircleUser from 'lucide-icons-qwik/icons/CircleUser';
import Star from 'lucide-icons-qwik/icons/Star';
import SiTrustpilot from 'simple-icons-qwik/icons/SiTrustpilot';

const testimonials = [
  {
    image:
      'https://user-images.trustpilot.com/65a592af0b3452001203b7e7/73x73.png',
    name: 'Wizzy SMP',
    title: 'Birdflop is the best Minecraft server host!',
    description: `
      Birdflop is the best Minecraft server hosting out there! Unbeatable pricing (due to their tax-exempt 501(c)3 non-profit status),
      amazing support on their Discord server and great servers! We have 24/7 access to all stats that we'd need to know
      like in/out network speed, average CPU usage per node, and a lot more. Birdflop is my recommendation to all my friends!
    `,
    link: 'https://www.trustpilot.com/reviews/65a592b5f66c25889e859abe',
  },
  {
    name: 'Beaunation',
    description: `
      I've been with Birdflop about a year and a half now. I've experienced amazing customer service and it's very obvious they prioritize the satisfaction of their customers over profits. I have 0 complaints and I rate this a 5 out of 5.
    `,
    link: 'https://www.trustpilot.com/reviews/62b14bd9787382efe2128729',
  },
  {
    name: 'Jmaster',
    description: `
      Amazing hosting, amazing staff, and top of the line performance. 11/10, and I recommend it to everyone. I can say with confidence, this is a valid host and has no cringe features.
    `,
    link: 'https://www.trustpilot.com/reviews/602d901e679d97052cdb67d1',
  },
  {
    name: 'Oliver Flynn',
    title: 'Great hosting',
    description: `
      Best hosting I have ever used. great owners, fast help, amazing servers. all around a good host.
    `,
    link: 'https://www.trustpilot.com/reviews/5fd91bba755dc10b4824093d',
  },
  {
    image:
      'https://user-images.trustpilot.com/5ee43541207f32075f73a687/73x73.png',
    name: 'sab',
    title: 'birdflop good',
    description: `
      best hosting service i've seen yet, fast servers, fair prices, beats any other hosting service i've heard of
    `,
    link: 'https://www.trustpilot.com/reviews/5fd91054755dc107e0c449a4',
  },
  {
    name: 'Arkadi Statsenko',
    description: `
      Amazing hosting provider, can recommend. The quality of services and support is outstanding, and all for a very reasonable price. Have been a client since 2021.
    `,
    link: 'https://www.trustpilot.com/reviews/655f9f61ead4189d862f06ce',
  },
  {
    image:
      'https://user-images.trustpilot.com/603d5a838063b500195c1f75/73x73.png',
    name: 'Kayla T.',
    description: `
      I've been using Birdflop for a week now and I've gotten service that is not only cheaper than a shared CPU VPS at a hosting provider, but excellent support from the support team on odd issues I've had.
      I would recommend them to anyone looking for a more personalized hosting experience with administrators that are open to looking at optimizing their platform to prevent cross-contamination of resource exhaustion.
    `,
    link: 'https://www.trustpilot.com/reviews/603d5b3cf85d750b98a48f2f',
  },
  {
    name: 'JustDoom',
    description: `
      Support is amazing, very fast and the staff are friendly. Friendly community and the owner created a discord bot that suggests what to optimize for your Minecraft server which helps the community a lot.
      The hardware is amazing and cheap. The panel used for servers is clean and looks good, it also works on mobile really well.
    `,
    link: 'https://www.trustpilot.com/reviews/6035f67ef85d7509d8e29acf',
  },
  {
    name: 'Lefty',
    description: `
      Ive had a great experience with this hosting so far, I currently have four servers hosted by Birdflop and each of them run very well.
      They provide quick support for issues/questions regarding hosting and for help with plugins too. Definitely would recommend :)
    `,
    link: 'https://www.trustpilot.com/reviews/5fd922b3755dc107e0c45e1d',
  },
];

export default component$(() => {
  // pick random 6 testimonials to show
  const sixTestimonials = testimonials
    .sort(() => 0.5 - Math.random())
    .slice(0, 6);

  return (
    <section class="home-section">
      <Anchor id="testimonials">
        <h3 id="testimonials" class="home-heading-anchored">
          Testimonials
        </h3>
      </Anchor>
      <div class="home-grid max-w-6xl">
        {sixTestimonials.map(({ name, image, title, description, link }) => {
          return (
            <a
              href={link}
              key={name}
              class="home-card-hover"
              onMouseMove$={(e, el) => Hoverable.onMouseMove$(e, el)}
              onMouseLeave$={(e, el) => Hoverable.onMouseLeave$(e, el)}
            >
              <h4 class="home-card-title">
                {image ? (
                  <img
                    src={image}
                    alt={name}
                    class="home-icon rounded-full object-cover"
                    width={30}
                    height={30}
                  />
                ) : (
                  <CircleUser class="home-icon" />
                )}
                {name}
              </h4>
              {title && <p class="font-bold">{title}</p>}
              <p class="text-lum-text-secondary whitespace-normal">
                {description}
              </p>
            </a>
          );
        })}
      </div>
      {/* Same grid as above so the card is exactly one column wide */}
      <div class="home-grid mt-2 max-w-6xl">
        <div
          class="home-card-hover home-grid-centered justify-center"
          onMouseMove$={(e, el) => Hoverable.onMouseMove$(e, el)}
          onMouseLeave$={(e, el) => Hoverable.onMouseLeave$(e, el)}
        >
          <h4 class="home-card-title">
            <Star class="home-icon" />
            More
          </h4>
          <p class="text-lum-text-secondary">
            Check out our Trustpilot page for more testimonials.
          </p>
          <div class="flex flex-wrap gap-2">
            <a
              href="https://www.trustpilot.com/review/birdflop.com"
              class="lum-btn lum-btn-p-3 rounded-lum-3 flex-1 fill-current"
            >
              <SiTrustpilot />
              Trustpilot
            </a>
          </div>
        </div>
      </div>
    </section>
  );
});

export const head = generateHead({});
