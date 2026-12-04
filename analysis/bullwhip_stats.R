# Statistical validation of Bullwhip amplification and weekly cost reduction
# Usage: Rscript analysis/bullwhip_stats.R path/to/snapshots.csv

args <- commandArgs(trailingOnly = TRUE)
csv_path <- if (length(args) >= 1) args[1] else "data/sample_snapshots.csv"

if (!file.exists(csv_path)) {
  stop(paste("CSV file not found:", csv_path))
}

df <- read.csv(csv_path, stringsAsFactors = FALSE)

cat("bullwhip statistical validation (R)\n")
cat("----------------------------------------------------\n")

policies <- unique(df$policy)
for (p in policies) {
  sub <- df[df$policy == p, ]
  retail <- sub[sub$tier == "retail", ]
  factory <- sub[sub$tier == "factory", ]

  demand_var <- var(retail$customer_demand)
  factory_var <- var(factory$order_placed)
  bwr <- factory_var / max(demand_var, 1e-6)
  total_cost <- sum(sub$weekly_cost)
  mean_weekly <- mean(tapply(sub$weekly_cost, sub$week, sum))

  cat(sprintf(
    "%-12s | bullwhip ratio: %6.2fx | total cost: $%9.2f | mean weekly: $%7.2f\n",
    p, bwr, total_cost, mean_weekly
  ))
}

weekly_cost_by_policy <- function(policy_name) {
  sub <- df[df$policy == policy_name, ]
  as.numeric(tapply(sub$weekly_cost, sub$week, sum))
}

if (all(c("siloed", "shared_pos") %in% policies)) {
  siloed_w <- weekly_cost_by_policy("siloed")
  shared_w <- weekly_cost_by_policy("shared_pos")
  tt <- t.test(siloed_w, shared_w, alternative = "greater")
  cat("\nWelch t-test (H1: siloed weekly cost > shared_pos weekly cost)\n")
  cat(sprintf("  t = %.3f, df = %.1f, p-value = %.6g\n", tt$statistic, tt$parameter, tt$p.value))
}
