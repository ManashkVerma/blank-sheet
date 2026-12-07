output "service_url" {
  description = "Public ALB DNS URL for the BlankSheet ECS service"
  value       = "http://${aws_lb.app.dns_name}"
}

output "ecr_repository_url" {
  description = "ECR repository URL for pushing container images"
  value       = aws_ecr_repository.app.repository_url
}

output "ecs_cluster_name" {
  description = "ECS Cluster name"
  value       = aws_ecs_cluster.app.name
}

output "ecs_service_name" {
  description = "ECS Service name"
  value       = aws_ecs_service.app.name
}

output "task_role_arn" {
  description = "IAM Task Role ARN used by the running container"
  value       = aws_iam_role.ecs_task.arn
}
