export function PageHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="my-2 mb-[18px] min-[744px]:mt-4 min-[744px]:mb-7">
      <h1 className="text-[30px] leading-[1.05] font-semibold tracking-[-0.03em] min-[744px]:text-[40px] min-[744px]:tracking-[-0.035em] min-[1180px]:text-[48px]">
        {title}
      </h1>
      {subtitle ? (
        <p className="mt-1.5 text-[14.5px] text-muted min-[744px]:text-base">
          {subtitle}
        </p>
      ) : null}
    </div>
  );
}
