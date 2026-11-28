import SiteShell from '../components/SiteShell';

export default function About() {
  return (
    <SiteShell title="How scoring works · News Analysis" narrow>
      <article className="about-page">
        <h1 className="page-heading">How scoring works</h1>

        <h2>What this covers</h2>
        <p>
          Long political videos from Republic Bharat, Aaj Tak, and Zee News. The daily job keeps a capped sample. This site lists only videos whose analysis finished. Failed, pending, and over-cap videos are left out.
        </p>

        <h2>What a band means</h2>
        <p>
          Toxicity, manipulation, and bias intensity are shown as Low, Medium, or High. The cuts are 0–3, 4–6, and 7–10. Toxicity is stored with that label. Bias intensity and manipulation are stored as a 0–10 score, and this site uses the same cuts to choose the word. Misinformation potential and title risk are stored directly as low, medium, or high. The number stays off the page because running the same transcript again does not always produce the same score.
        </p>

        <h2>What bias type means</h2>
        <p>
          One primary label from a fixed list, such as Pro-BJP, Pro-Congress, Neutral, or Multi-perspective. Neutral and multi-perspective are not the other side of a party scale. Every other label uses the same color.
        </p>

        <h2>What claims are</h2>
        <p>
          Lines the model extracted from the captions. Nothing on a claim is a true or false mark. Misinformation potential is a risk band for the whole video, not a check of each claim.
        </p>

        <h2>How a video gets here</h2>
        <p>
          A video has to fall in the length band, match a title keyword, and pass a short political check. Each channel is capped per day. A transcript is pulled from auto-generated captions, then one analysis pass writes the labels. The video page prints the stored prompt version for that row when it has one.
        </p>
      </article>
    </SiteShell>
  );
}
