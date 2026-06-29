import { useMemo } from "react";
import { Link } from "wouter";
import { formatDistanceToNow } from "date-fns";
import { 
  useGetStatsSummary, 
  useListWebhooks,
  getGetStatsSummaryQueryKey,
  getListWebhooksQueryKey
} from "@workspace/api-client-react";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Activity, Clock, Inbox, Box, Zap, ArrowRight, BarChart } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";

function StatsCards() {
  const { data: stats, isLoading } = useGetStatsSummary({
    query: { queryKey: getGetStatsSummaryQueryKey(), refetchInterval: 30000 }
  });

  if (isLoading) {
    return (
      <div className="grid gap-4 md:grid-cols-3 mb-8">
        {[1, 2, 3].map(i => (
          <Card key={i} className="animate-pulse">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-4 rounded-full" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-8 w-16" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-3 mb-8">
      <Card className="hover-elevate transition-colors border-primary/10">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Total Webhooks</CardTitle>
          <Box className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold font-mono tracking-tight" data-testid="text-stat-webhooks">
            {stats?.totalWebhooks || 0}
          </div>
        </CardContent>
      </Card>
      
      <Card className="hover-elevate transition-colors border-primary/10">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Total Messages</CardTitle>
          <Inbox className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold font-mono tracking-tight" data-testid="text-stat-total-messages">
            {stats?.totalMessages || 0}
          </div>
        </CardContent>
      </Card>

      <Card className="hover-elevate transition-colors border-primary/10">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Messages (24h)</CardTitle>
          <Zap className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold font-mono tracking-tight text-primary" data-testid="text-stat-24h-messages">
            {stats?.messagesLast24h || 0}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function Dashboard() {
  const { data: webhooks, isLoading } = useListWebhooks({
    query: { queryKey: getListWebhooksQueryKey(), refetchInterval: 30000 }
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div>
        <h2 className="text-2xl font-bold tracking-tight mb-2 flex items-center gap-2">
          <BarChart className="h-6 w-6 text-primary" />
          Overview
        </h2>
        <p className="text-muted-foreground">Monitor your incoming webhook traffic and endpoints.</p>
      </div>

      <StatsCards />

      <div>
        <h3 className="text-xl font-semibold tracking-tight mb-4">Endpoints</h3>
        
        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map(i => (
              <Card key={i} className="animate-pulse">
                <CardHeader>
                  <Skeleton className="h-5 w-1/2 mb-2" />
                  <Skeleton className="h-4 w-3/4" />
                </CardHeader>
                <CardContent>
                  <Skeleton className="h-4 w-full mb-2" />
                  <Skeleton className="h-4 w-2/3" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : !webhooks?.length ? (
          <Card className="border-dashed bg-muted/30">
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center mb-4">
                <Box className="h-6 w-6 text-primary" />
              </div>
              <h3 className="text-lg font-semibold mb-2">No webhooks yet</h3>
              <p className="text-sm text-muted-foreground mb-6 max-w-sm">
                Create a webhook endpoint to start receiving and inspecting HTTP requests.
              </p>
              <div className="flex gap-4">
                <span className="text-sm font-medium text-muted-foreground">Use the "New Webhook" button in the navigation bar to begin.</span>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {webhooks.map((webhook, i) => (
              <Card 
                key={webhook.id} 
                className="flex flex-col group hover-elevate transition-all border-border hover:border-primary/50"
                style={{
                  animationDelay: `${i * 50}ms`,
                }}
                data-testid={`card-webhook-${webhook.id}`}
              >
                <CardHeader className="pb-3">
                  <div className="flex justify-between items-start gap-4">
                    <div className="space-y-1 overflow-hidden">
                      <CardTitle className="text-lg truncate font-mono text-primary group-hover:text-primary transition-colors">
                        {webhook.name}
                      </CardTitle>
                      {webhook.description ? (
                        <CardDescription className="line-clamp-2 text-xs">
                          {webhook.description}
                        </CardDescription>
                      ) : (
                        <CardDescription className="text-xs italic text-muted-foreground/50">
                          No description
                        </CardDescription>
                      )}
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="flex-1 pb-3">
                  <div className="flex items-center gap-4 text-sm text-muted-foreground font-mono">
                    <div className="flex items-center gap-1.5" title="Total messages received">
                      <Inbox className="h-3.5 w-3.5" />
                      <span>{webhook.messageCount}</span>
                    </div>
                    {webhook.lastReceivedAt && (
                      <div className="flex items-center gap-1.5" title="Last received">
                        <Clock className="h-3.5 w-3.5" />
                        <span>{formatDistanceToNow(new Date(webhook.lastReceivedAt), { addSuffix: true })}</span>
                      </div>
                    )}
                  </div>
                </CardContent>
                <CardFooter className="pt-0">
                  <Link 
                    href={`/webhooks/${webhook.id}`} 
                    data-testid={`link-view-${webhook.id}`}
                    className={buttonVariants({ variant: "secondary", className: "w-full justify-between group/btn bg-secondary/50 hover:bg-secondary" })}
                  >
                    <span>Inspect</span>
                    <ArrowRight className="h-4 w-4 opacity-50 group-hover/btn:opacity-100 group-hover/btn:translate-x-1 transition-all" />
                  </Link>
                </CardFooter>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
