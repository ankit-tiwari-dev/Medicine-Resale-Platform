/**
 * One heading style for every landing section: a sentence-case serif h2
 * and an optional short lead paragraph.
 */
const LandingSectionTitle = ({ id, title, lead, className = "" }) => {
  return (
    <div className={`max-w-2xl space-y-3 ${className}`}>
      <h2
        id={id}
        className="font-serif text-3xl lg:text-[2.5rem] font-semibold tracking-tight leading-[1.15] text-foreground"
      >
        {title}
      </h2>
      {lead && <p className="text-base lg:text-lg leading-relaxed text-muted-foreground">{lead}</p>}
    </div>
  );
};

export default LandingSectionTitle;
